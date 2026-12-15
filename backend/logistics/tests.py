from datetime import time, timedelta
from decimal import Decimal
import re
import threading
from unittest.mock import patch

from django.contrib.auth.hashers import check_password, make_password
from django.core import mail
from django.core.exceptions import ValidationError
from django.db import OperationalError, connections
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from logistics.models import (
    DeliveryAgent,
    DeliveryOTPAuditLog,
    DeliveryTask,
    DeliveryVerificationOTP,
)
from orders.models import Order
from shops.models import Shop
from users.models import User



class ShopAdminDeliveryAgentManagementTests(APITestCase):

    def setUp(self):
        self.password = "StrongPassword123!"

        # Shop 1 Admin and approved Shop 1
        self.shop_admin_1 = User.objects.create_user(
            username="shop1_admin",
            email="shop1_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop_1 = Shop.objects.create(
            shop_admin=self.shop_admin_1,
            shop_name="Primary Cleaners",
            contact_number="9876543210",
            address_line="123 Main Road",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )

        # Shop 2 Admin and approved Shop 2
        self.shop_admin_2 = User.objects.create_user(
            username="shop2_admin",
            email="shop2_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop_2 = Shop.objects.create(
            shop_admin=self.shop_admin_2,
            shop_name="Secondary Cleaners",
            contact_number="9876543211",
            address_line="456 Cross Street",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )

        # Unapproved shop admin
        self.unapproved_shop_admin = User.objects.create_user(
            username="unapproved_admin",
            email="unapproved@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.unapproved_shop = Shop.objects.create(
            shop_admin=self.unapproved_shop_admin,
            shop_name="Pending Cleaners",
            contact_number="9876543212",
            address_line="789 Pending Ave",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=False,
        )

        # Unlinked shop admin
        self.unlinked_shop_admin = User.objects.create_user(
            username="unlinked_admin",
            email="unlinked@example.com",
            password=self.password,
            role="shop_admin",
        )

        # Other roles
        self.customer = User.objects.create_user(
            username="customer_user",
            email="customer@example.com",
            password=self.password,
            role="customer",
        )
        self.platform_admin = User.objects.create_user(
            username="platform_admin_user",
            email="platform@example.com",
            password=self.password,
            role="platform_admin",
        )

        # Existing Delivery Agent on Shop 1
        self.existing_agent_user = User.objects.create_user(
            username="agent_existing",
            email="existing_agent@example.com",
            password=self.password,
            role="delivery_agent",
            first_name="Existing",
            last_name="Agent",
            phone_number="9876543200",
        )
        self.existing_agent = DeliveryAgent.objects.create(
            user=self.existing_agent_user,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=False,
        )

    # 1. Successful registration creates the User and DeliveryAgent profile
    def test_successful_registration_creates_user_and_agent_profile(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        payload = {
            "username": "agent_arun",
            "email": "arun@example.com",
            "first_name": "Arun",
            "last_name": "Kumar",
            "phone_number": "9876543299",
            "shift_starts_at": "08:30:00",
            "shift_ends_at": "17:30:00",
            "is_active": True,
        }

        res = self.client.post("/api/shop-admin/delivery-agents/", payload, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["user"]["username"], "agent_arun")
        self.assertEqual(res.data["user"]["email"], "arun@example.com")
        self.assertEqual(res.data["user"]["first_name"], "Arun")
        self.assertEqual(res.data["user"]["last_name"], "Kumar")
        self.assertEqual(res.data["user"]["phone_number"], "+919876543299")
        self.assertEqual(res.data["shift_starts_at"], "08:30:00")
        self.assertEqual(res.data["shift_ends_at"], "17:30:00")
        self.assertTrue(res.data["is_active"])
        self.assertFalse(res.data["is_online"])
        self.assertFalse(res.data["phone_verified"])
        self.assertFalse(res.data["email_verified"])
        self.assertTrue(res.data["agent_id"].startswith("VC-AGT-"))
        self.assertEqual(res.data["shop"], self.shop_1.id)

        # Verify DB records
        user = User.objects.get(username="agent_arun")
        self.assertEqual(user.email, "arun@example.com")
        self.assertEqual(user.role, "delivery_agent")
        self.assertFalse(user.has_usable_password())

        agent = DeliveryAgent.objects.get(user=user)
        self.assertEqual(agent.shop, self.shop_1)
        self.assertEqual(agent.shift_starts_at, time(8, 30))
        self.assertEqual(agent.shift_ends_at, time(17, 30))
        self.assertTrue(agent.is_active)
        self.assertFalse(agent.is_online)
        self.assertFalse(agent.phone_verified)
        self.assertFalse(agent.email_verified)

    # 2. The new user's role is strictly delivery_agent
    def test_new_user_role_is_strictly_delivery_agent(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        # Supplying protected 'role' is rejected
        payload_tampered = {
            "username": "tampered_role_agent",
            "email": "tampered@example.com",
            "role": "platform_admin",  # Tampered role
            "phone_number": "9876543291",
            "shift_starts_at": "09:00:00",
            "shift_ends_at": "18:00:00",
        }
        res_tampered = self.client.post("/api/shop-admin/delivery-agents/", payload_tampered, format="json")
        self.assertEqual(res_tampered.status_code, 400)
        self.assertIn("role", res_tampered.data)

        # Normal registration assigns role strictly as delivery_agent
        payload_valid = {
            "username": "valid_role_agent",
            "email": "valid_role@example.com",
            "phone_number": "9876543291",
            "shift_starts_at": "09:00:00",
            "shift_ends_at": "18:00:00",
        }
        res = self.client.post("/api/shop-admin/delivery-agents/", payload_valid, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["user"]["role"], "delivery_agent")

        user = User.objects.get(username="valid_role_agent")
        self.assertEqual(user.role, "delivery_agent")

    # 3. Delivery agents are assigned an unusable password and passwords are never exposed
    def test_delivery_agents_assigned_unusable_password_and_no_password_exposed(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        payload = {
            "username": "unusable_pass_agent",
            "email": "unusable@example.com",
            "phone_number": "9876543292",
            "shift_starts_at": "09:00:00",
            "shift_ends_at": "18:00:00",
        }

        res = self.client.post("/api/shop-admin/delivery-agents/", payload, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertNotIn("password", res.data)
        self.assertNotIn("password_hash", res.data)
        self.assertNotIn("password", res.data.get("user", {}))

        user = User.objects.get(username="unusable_pass_agent")
        self.assertFalse(user.has_usable_password())

    # 4. Invalid registration data is rejected
    def test_invalid_registration_data_rejected(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        # Missing username
        res_no_username = self.client.post(
            "/api/shop-admin/delivery-agents/",
            {
                "email": "invalid1@example.com",
                "phone_number": "9876543293",
                "shift_starts_at": "09:00:00",
                "shift_ends_at": "18:00:00",
            },
            format="json",
        )
        self.assertEqual(res_no_username.status_code, 400)
        self.assertIn("username", res_no_username.data)

        # Missing email
        res_no_email = self.client.post(
            "/api/shop-admin/delivery-agents/",
            {
                "username": "agent_invalid_2",
                "phone_number": "9876543294",
                "shift_starts_at": "09:00:00",
                "shift_ends_at": "18:00:00",
            },
            format="json",
        )
        self.assertEqual(res_no_email.status_code, 400)
        self.assertIn("email", res_no_email.data)

        # Missing phone number
        res_no_phone = self.client.post(
            "/api/shop-admin/delivery-agents/",
            {
                "username": "agent_invalid_phone",
                "email": "invalidphone@example.com",
                "shift_starts_at": "09:00:00",
                "shift_ends_at": "18:00:00",
            },
            format="json",
        )
        self.assertEqual(res_no_phone.status_code, 400)
        self.assertIn("phone_number", res_no_phone.data)

        # Identical shift start and end times
        res_times = self.client.post(
            "/api/shop-admin/delivery-agents/",
            {
                "username": "agent_invalid_3",
                "email": "invalid3@example.com",
                "phone_number": "9876543295",
                "shift_starts_at": "09:00:00",
                "shift_ends_at": "09:00:00",
            },
            format="json",
        )
        self.assertEqual(res_times.status_code, 400)
        self.assertIn("shift_ends_at", res_times.data)

    # 5. Duplicate usernames and emails are handled safely
    def test_duplicate_username_and_email_rejected(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        # Username collision
        res_user_dup = self.client.post(
            "/api/shop-admin/delivery-agents/",
            {
                "username": self.existing_agent_user.username,
                "email": "different_email@example.com",
                "phone_number": "9876543296",
                "shift_starts_at": "09:00:00",
                "shift_ends_at": "18:00:00",
            },
            format="json",
        )
        self.assertEqual(res_user_dup.status_code, 400)
        self.assertIn("username", res_user_dup.data)

        # Email collision (case-insensitive)
        res_email_dup = self.client.post(
            "/api/shop-admin/delivery-agents/",
            {
                "username": "brand_new_agent_username",
                "email": self.existing_agent_user.email.upper(),
                "phone_number": "9876543297",
                "shift_starts_at": "09:00:00",
                "shift_ends_at": "18:00:00",
            },
            format="json",
        )
        self.assertEqual(res_email_dup.status_code, 400)
        self.assertIn("email", res_email_dup.data)

    # 6. Failed profile creation rolls back user creation
    def test_failed_profile_creation_rolls_back_user_creation(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        payload = {
            "username": "rollback_agent",
            "email": "rollback@example.com",
            "phone_number": "9876543298",
            "shift_starts_at": "09:00:00",
            "shift_ends_at": "18:00:00",
        }

        # Mock DeliveryAgent.objects.create to raise an unexpected runtime error
        with patch.object(DeliveryAgent.objects, "create", side_effect=RuntimeError("Simulated DB error")):
            with self.assertRaises(RuntimeError):
                self.client.post("/api/shop-admin/delivery-agents/", payload, format="json")

        # Confirm User was rolled back and does not exist in DB
        self.assertFalse(User.objects.filter(username="rollback_agent").exists())
        self.assertFalse(User.objects.filter(email="rollback@example.com").exists())

    # 7. Shop Admin can list only agents belonging to their shop
    def test_shop_admin_can_list_and_filter_only_own_shop_agents(self):
        # Create an agent for Shop 2
        agent_user_2 = User.objects.create_user(
            username="shop2_delivery_agent",
            email="shop2_agent@example.com",
            password=self.password,
            role="delivery_agent",
            phone_number="+919876543220",
        )
        DeliveryAgent.objects.create(
            user=agent_user_2,
            shop=self.shop_2,
            shift_starts_at=time(10),
            shift_ends_at=time(19),
            is_active=True,
        )

        # Create another agent for Shop 1 (inactive)
        agent_user_inactive = User.objects.create_user(
            username="shop1_inactive_agent",
            email="shop1_inactive@example.com",
            password=self.password,
            role="delivery_agent",
            phone_number="+919876543221",
            first_name="InactiveName",
        )
        DeliveryAgent.objects.create(
            user=agent_user_inactive,
            shop=self.shop_1,
            shift_starts_at=time(8),
            shift_ends_at=time(16),
            is_active=False,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res.status_code, 200)

        results = res.data.get("results", res.data)
        self.assertEqual(len(results), 2)
        agent_ids = [a["id"] for a in results]
        self.assertIn(self.existing_agent.id, agent_ids)

        # Filter by active status
        res_active = self.client.get("/api/shop-admin/delivery-agents/?is_active=true")
        active_results = res_active.data.get("results", res_active.data)
        self.assertEqual(len(active_results), 1)
        self.assertEqual(active_results[0]["id"], self.existing_agent.id)

        res_inactive = self.client.get("/api/shop-admin/delivery-agents/?is_active=false")
        inactive_results = res_inactive.data.get("results", res_inactive.data)
        self.assertEqual(len(inactive_results), 1)
        self.assertFalse(inactive_results[0]["is_active"])

        # Search filter
        res_search = self.client.get("/api/shop-admin/delivery-agents/?search=InactiveName")
        search_results = res_search.data.get("results", res_search.data)
        self.assertEqual(len(search_results), 1)
        self.assertEqual(search_results[0]["user"]["first_name"], "InactiveName")

    # 8. Shop Admin cannot access or modify another shop's agents
    def test_shop_admin_cannot_access_or_modify_another_shops_agent(self):
        agent_user_2 = User.objects.create_user(
            username="other_shop_agent",
            email="other_shop_agent@example.com",
            password=self.password,
            role="delivery_agent",
            phone_number="+919876543222",
        )
        agent_2 = DeliveryAgent.objects.create(
            user=agent_user_2,
            shop=self.shop_2,
            shift_starts_at=time(10),
            shift_ends_at=time(19),
            is_active=True,
        )

        self.client.force_authenticate(user=self.shop_admin_1)

        # GET detail returns 404
        res_get = self.client.get(f"/api/shop-admin/delivery-agents/{agent_2.id}/")
        self.assertEqual(res_get.status_code, 404)

        # PATCH update returns 404
        res_patch = self.client.patch(
            f"/api/shop-admin/delivery-agents/{agent_2.id}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(res_patch.status_code, 404)

        agent_2.refresh_from_db()
        self.assertTrue(agent_2.is_active)

    # 9. Client-supplied shop_id cannot override authenticated shop
    def test_client_supplied_shop_id_cannot_override_authenticated_shop(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        # Supplying protected 'shop' field is rejected with 400
        payload_shop = {
            "username": "hijack_shop_agent_1",
            "email": "hijack1@example.com",
            "phone_number": "9876543298",
            "shop": self.shop_2.id,
            "shift_starts_at": "09:00:00",
            "shift_ends_at": "18:00:00",
        }
        res_shop = self.client.post("/api/shop-admin/delivery-agents/", payload_shop, format="json")
        self.assertEqual(res_shop.status_code, 400)
        self.assertIn("shop", res_shop.data)

        # Supplying shop_id does not override authenticated shop
        payload_shop_id = {
            "username": "hijack_shop_agent_2",
            "email": "hijack2@example.com",
            "phone_number": "9876543299",
            "shop_id": self.shop_2.id,
            "shift_starts_at": "09:00:00",
            "shift_ends_at": "18:00:00",
        }
        res = self.client.post("/api/shop-admin/delivery-agents/", payload_shop_id, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["shop"], self.shop_1.id)

        agent = DeliveryAgent.objects.get(user__username="hijack_shop_agent_2")
        self.assertEqual(agent.shop, self.shop_1)

    # 10. Unauthorized roles cannot register or manage agents
    def test_unauthorized_roles_cannot_register_or_manage_agents(self):
        # 1. Unauthenticated
        res_unauth = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res_unauth.status_code, 401)

        # 2. Customer
        self.client.force_authenticate(user=self.customer)
        res_cust = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res_cust.status_code, 403)

        # 3. Delivery Agent
        self.client.force_authenticate(user=self.existing_agent_user)
        res_agent = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res_agent.status_code, 403)

        # 4. Platform Admin
        self.client.force_authenticate(user=self.platform_admin)
        res_plat = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res_plat.status_code, 403)

        # 5. Unapproved Shop Admin
        self.client.force_authenticate(user=self.unapproved_shop_admin)
        res_unapp = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res_unapp.status_code, 403)

        # 6. Unlinked Shop Admin
        self.client.force_authenticate(user=self.unlinked_shop_admin)
        res_unlinked = self.client.get("/api/shop-admin/delivery-agents/")
        self.assertEqual(res_unlinked.status_code, 403)

    # 11. Agents cannot modify admin-controlled fields or shop association (rejected with 400)
    def test_agents_cannot_modify_admin_controlled_fields_or_shop_association(self):
        self.client.force_authenticate(user=self.existing_agent_user)

        # Calling availability endpoint with admin fields returns 400
        res = self.client.patch(
            "/api/delivery-agent/availability/",
            {
                "is_online": True,
                "is_active": False,
                "shop_id": self.shop_2.id,
                "shift_starts_at": "00:00:00",
                "role": "platform_admin",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("is_active", res.data)
        self.assertIn("shop_id", res.data)
        self.assertIn("shift_starts_at", res.data)
        self.assertIn("role", res.data)

        # Confirm database state was NOT modified
        self.existing_agent.refresh_from_db()
        self.assertFalse(self.existing_agent.is_online)
        self.assertTrue(self.existing_agent.is_active)
        self.assertEqual(self.existing_agent.shop, self.shop_1)
        self.assertEqual(self.existing_agent.shift_starts_at, time(9))

        # Ordinary valid request succeeds
        res_valid = self.client.patch(
            "/api/delivery-agent/availability/",
            {"is_online": True},
            format="json",
        )
        self.assertEqual(res_valid.status_code, 200, res_valid.data)
        self.existing_agent.refresh_from_db()
        self.assertTrue(self.existing_agent.is_online)

    # 12. Deactivated agents cannot switch themselves online
    def test_deactivated_agents_cannot_switch_themselves_online(self):
        # Admin deactivates the agent
        self.client.force_authenticate(user=self.shop_admin_1)
        res_deact = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(res_deact.status_code, 200)
        self.assertFalse(res_deact.data["is_active"])
        self.assertFalse(res_deact.data["is_online"])

        # Agent tries to switch online via availability endpoint
        self.existing_agent_user.refresh_from_db()
        self.client.force_authenticate(user=self.existing_agent_user)
        res_online = self.client.patch(
            "/api/delivery-agent/availability/",
            {"is_online": True},
            format="json",
        )
        self.assertEqual(res_online.status_code, 403)

        self.existing_agent.refresh_from_db()
        self.assertFalse(self.existing_agent.is_online)

        # Direct model clean validation test
        self.existing_agent.is_online = True
        with self.assertRaises(ValidationError) as ctx:
            self.existing_agent.clean()
        self.assertIn("inactive", str(ctx.exception).lower())

    # 13. Existing logistics and order behavior remains intact
    def test_existing_logistics_and_order_behavior_remains_intact(self):
        # 1. Customer places order
        order = Order.objects.create(
            customer=self.customer,
            shop=self.shop_1,
            pickup_address_line="123 Customer St",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            total_amount=Decimal("200.00"),
            order_status="placed",
            payment_status="pending",
        )

        # 2. Make agent online
        self.existing_agent.is_online = True
        self.existing_agent.save()

        # 3. Shop admin accepts order -> auto-creates pickup task assigned to online agent
        self.client.force_authenticate(user=self.shop_admin_1)
        res_accept = self.client.post(f"/api/shop-admin/orders/{order.id}/accept/")
        self.assertEqual(res_accept.status_code, 200)

        tasks = DeliveryTask.objects.filter(order=order, task_type="pickup")
        self.assertEqual(tasks.count(), 1)
        pickup_task = tasks.first()
        self.assertEqual(pickup_task.status, "assigned")
        self.assertEqual(pickup_task.delivery_agent, self.existing_agent)

    # 14. Fix 1: DeliveryAgent deactivation invariant with update_fields
    def test_delivery_agent_deactivation_invariant_with_update_fields(self):
        # 1. Create an active, online agent
        user = User.objects.create_user(
            username="online_agent_test",
            email="online_agent@example.com",
            password=self.password,
            role="delivery_agent",
            phone_number="+919876543223",
        )
        agent = DeliveryAgent.objects.create(
            user=user,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=True,
        )
        self.assertTrue(agent.is_online)
        self.assertTrue(agent.is_active)

        # 2. Set is_active=False
        agent.is_active = False

        # 3. Call save(update_fields=[...]) without is_online
        agent.save(update_fields=["is_active", "updated_at"])

        # 4. Reload from database
        agent.refresh_from_db()

        # 5. Confirm is_active=False and is_online=False
        self.assertFalse(agent.is_active)
        self.assertFalse(agent.is_online)

    # 15. Fix 2: Shop Admin cannot update immutable fields (rejected with 400)
    def test_shop_admin_cannot_update_immutable_fields(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        res = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            {
                "shop": self.shop_2.id,
                "shop_id": self.shop_2.id,
                "is_online": True,
                "role": "platform_admin",
                "user": 999,
                "user_id": 999,
                "username": "hacked_user",
                "email": "hacked@example.com",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        for field in ["shop", "shop_id", "is_online", "role", "user", "user_id", "username", "email"]:
            self.assertIn(field, res.data)

        # Confirm DB is untouched
        self.existing_agent.refresh_from_db()
        self.assertEqual(self.existing_agent.shop, self.shop_1)
        self.assertFalse(self.existing_agent.is_online)
        self.existing_agent_user.refresh_from_db()
        self.assertEqual(self.existing_agent_user.role, "delivery_agent")
        self.assertEqual(self.existing_agent_user.username, "agent_existing")
        self.assertEqual(self.existing_agent_user.email, "existing_agent@example.com")

    # 16. Fix 3: Inactive User with active DeliveryAgent profile is denied access (403)
    def test_inactive_user_with_active_agent_profile_denied_access(self):
        # Deactivate user at User model level while DeliveryAgent remains is_active=True
        self.existing_agent_user.is_active = False
        self.existing_agent_user.save(update_fields=["is_active"])

        self.existing_agent.refresh_from_db()
        self.assertTrue(self.existing_agent.is_active)

        self.client.force_authenticate(user=self.existing_agent_user)
        res = self.client.get("/api/delivery-agent/availability/")
        self.assertEqual(res.status_code, 403)

        res_patch = self.client.patch(
            "/api/delivery-agent/availability/",
            {"is_online": True},
            format="json",
        )
        self.assertEqual(res_patch.status_code, 403)

    # 17. Fix 4: Updating first name, last name, and phone number persists to User
    def test_shop_admin_update_user_fields_persists(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        payload = {
            "first_name": "UpdatedFirst",
            "last_name": "UpdatedLast",
            "phone_number": "9123456789",
        }
        res = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            payload,
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["user"]["first_name"], "UpdatedFirst")
        self.assertEqual(res.data["user"]["last_name"], "UpdatedLast")
        self.assertEqual(res.data["user"]["phone_number"], "+919123456789")

        # Verify persisted on User model in DB
        self.existing_agent_user.refresh_from_db()
        self.assertEqual(self.existing_agent_user.first_name, "UpdatedFirst")
        self.assertEqual(self.existing_agent_user.last_name, "UpdatedLast")
        self.assertEqual(self.existing_agent_user.phone_number, "+919123456789")

    # 18. Fix 4: Valid partial shift-hour update
    def test_shop_admin_valid_partial_shift_hour_update(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        # Update shift_starts_at only to 10:00
        res_start = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            {"shift_starts_at": "10:00:00"},
            format="json",
        )
        self.assertEqual(res_start.status_code, 200, res_start.data)
        self.assertEqual(res_start.data["shift_starts_at"], "10:00:00")
        self.assertEqual(res_start.data["shift_ends_at"], "18:00:00")

        self.existing_agent.refresh_from_db()
        self.assertEqual(self.existing_agent.shift_starts_at, time(10))
        self.assertEqual(self.existing_agent.shift_ends_at, time(18))

        # Update shift_ends_at only to 19:00
        res_end = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            {"shift_ends_at": "19:00:00"},
            format="json",
        )
        self.assertEqual(res_end.status_code, 200, res_end.data)
        self.assertEqual(res_end.data["shift_starts_at"], "10:00:00")
        self.assertEqual(res_end.data["shift_ends_at"], "19:00:00")

        self.existing_agent.refresh_from_db()
        self.assertEqual(self.existing_agent.shift_starts_at, time(10))
        self.assertEqual(self.existing_agent.shift_ends_at, time(19))

    # 19. Fix 4: Invalid partial shift-hour update (start and end become identical)
    def test_shop_admin_invalid_partial_shift_boundary_collision_rejected(self):
        self.client.force_authenticate(user=self.shop_admin_1)

        # Attempt to set shift_starts_at to 18:00:00 (matching existing shift_ends_at)
        res_collision = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            {"shift_starts_at": "18:00:00"},
            format="json",
        )
        self.assertEqual(res_collision.status_code, 400)
        self.assertIn("shift_ends_at", res_collision.data)

        # Attempt to set shift_ends_at to 09:00:00 (matching existing shift_starts_at)
        res_collision_2 = self.client.patch(
            f"/api/shop-admin/delivery-agents/{self.existing_agent.id}/",
            {"shift_ends_at": "09:00:00"},
            format="json",
        )
        self.assertEqual(res_collision_2.status_code, 400)
        self.assertIn("shift_ends_at", res_collision_2.data)

        self.existing_agent.refresh_from_db()
        self.assertEqual(self.existing_agent.shift_starts_at, time(9))
        self.assertEqual(self.existing_agent.shift_ends_at, time(18))

    # 20. Fix 4: Successful GET /api/delivery-agent/availability/
    def test_delivery_agent_get_availability_success(self):
        self.client.force_authenticate(user=self.existing_agent_user)
        res = self.client.get("/api/delivery-agent/availability/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["agent_id"], self.existing_agent.id)
        self.assertTrue(res.data["is_active"])
        self.assertFalse(res.data["is_online"])
        self.assertEqual(res.data["shift_starts_at"], time(9))
        self.assertEqual(res.data["shift_ends_at"], time(18))


class ShopAdminDeliveryTaskManagementTests(APITestCase):

    def setUp(self):
        self.password = "StrongPassword123!"

        # Shop 1 Admin & approved Shop 1
        self.shop_admin_1 = User.objects.create_user(
            username="task_shop1_admin",
            email="task_shop1_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop_1 = Shop.objects.create(
            shop_admin=self.shop_admin_1,
            shop_name="Clean Express",
            contact_number="9876543201",
            address_line="100 Express Road",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )

        # Shop 2 Admin & approved Shop 2
        self.shop_admin_2 = User.objects.create_user(
            username="task_shop2_admin",
            email="task_shop2_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop_2 = Shop.objects.create(
            shop_admin=self.shop_admin_2,
            shop_name="Quick Wash",
            contact_number="9876543202",
            address_line="200 Quick Ave",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )

        # Ineligible shop admins
        self.unapproved_shop_admin = User.objects.create_user(
            username="task_unapproved_admin",
            email="task_unapproved@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.unapproved_shop = Shop.objects.create(
            shop_admin=self.unapproved_shop_admin,
            shop_name="Pending Cleaners 2",
            contact_number="9876543203",
            address_line="300 Pending Blvd",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=False,
        )
        self.unlinked_shop_admin = User.objects.create_user(
            username="task_unlinked_admin",
            email="task_unlinked@example.com",
            password=self.password,
            role="shop_admin",
        )

        # Other roles
        self.customer = User.objects.create_user(
            username="task_customer",
            email="task_customer@example.com",
            first_name="Deepak",
            last_name="Menon",
            phone_number="9876543299",
            password=self.password,
            role="customer",
        )
        self.platform_admin = User.objects.create_user(
            username="task_plat_admin",
            email="task_plat_admin@example.com",
            password=self.password,
            role="platform_admin",
        )

        # Delivery Agents for Shop 1
        # 1. Active, online agent
        self.agent_user_1 = User.objects.create_user(
            username="task_agent_1",
            email="task_agent_1@example.com",
            first_name="Rahul",
            last_name="Nair",
            phone_number="9876543210",
            password=self.password,
            role="delivery_agent",
        )
        self.agent_1 = DeliveryAgent.objects.create(
            user=self.agent_user_1,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=True,
        )

        # 2. Active, offline agent (for advance scheduling)
        self.agent_user_offline = User.objects.create_user(
            username="task_agent_offline",
            email="task_agent_offline@example.com",
            first_name="Sanjay",
            last_name="Verma",
            phone_number="9876543211",
            password=self.password,
            role="delivery_agent",
        )
        self.agent_offline = DeliveryAgent.objects.create(
            user=self.agent_user_offline,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=False,
        )

        # 3. Inactive agent profile
        self.agent_user_inactive = User.objects.create_user(
            username="task_agent_inactive",
            email="task_agent_inactive@example.com",
            password=self.password,
            phone_number="+919876543225",
            role="delivery_agent",
        )
        self.agent_inactive = DeliveryAgent.objects.create(
            user=self.agent_user_inactive,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=False,
            is_online=False,
        )

        # 4. Active agent profile with inactive user
        self.agent_user_user_inactive = User.objects.create_user(
            username="task_agent_user_inactive",
            email="task_agent_user_inact@example.com",
            password=self.password,
            phone_number="+919876543226",
            role="delivery_agent",
            is_active=False,
        )
        self.agent_with_inactive_user = DeliveryAgent.objects.create(
            user=self.agent_user_user_inactive,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=False,
        )

        # Delivery Agent for Shop 2
        self.agent_user_shop2 = User.objects.create_user(
            username="task_agent_shop2",
            email="task_agent_shop2@example.com",
            password=self.password,
            phone_number="+919876543227",
            role="delivery_agent",
        )
        self.agent_shop2 = DeliveryAgent.objects.create(
            user=self.agent_user_shop2,
            shop=self.shop_2,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=True,
        )

    def create_order(self, shop=None, order_status="placed", order_number=None):
        shop = shop or self.shop_1
        order = Order.objects.create(
            customer=self.customer,
            shop=shop,
            pickup_address_line="Flat 4B, Riverview Apartments",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            total_amount=Decimal("150.00"),
            order_status=order_status,
            payment_status="pending",
        )
        if order_number:
            order.order_number = order_number
            order.save(update_fields=["order_number"])
        return order

    def create_task(self, order, task_type="pickup", status="unassigned", delivery_agent=None, scheduled_at=None):
        task = DeliveryTask.objects.filter(order=order, task_type=task_type).first()
        if not task:
            return DeliveryTask.objects.create(
                order=order,
                task_type=task_type,
                status=status,
                delivery_agent=delivery_agent,
                scheduled_at=scheduled_at,
            )
        task.status = status
        task.delivery_agent = delivery_agent
        task.scheduled_at = scheduled_at
        task.save()
        return task

    # 1. Shop Admin can list own shop delivery tasks
    def test_shop_admin_can_list_own_shop_delivery_tasks(self):
        order_1 = self.create_order(self.shop_1)
        task_1 = self.create_task(order_1, task_type="pickup", status="unassigned")
        task_2 = self.create_task(order_1, task_type="delivery", status="assigned", delivery_agent=self.agent_1)

        order_2 = self.create_order(self.shop_2)
        self.create_task(order_2, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.get("/api/shop-admin/delivery-tasks/")
        self.assertEqual(res.status_code, 200, res.data)

        results = res.data.get("results", res.data)
        self.assertEqual(len(results), 2)
        task_ids = [t["id"] for t in results]
        self.assertIn(task_1.id, task_ids)
        self.assertIn(task_2.id, task_ids)

    # 2. Shop Admin can retrieve own shop task detail
    def test_shop_admin_can_retrieve_own_shop_task_detail(self):
        order = self.create_order(self.shop_1, order_number="DRY000888")
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.get(f"/api/shop-admin/delivery-tasks/{task.id}/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["id"], task.id)
        self.assertEqual(res.data["task_type"], "pickup")
        self.assertEqual(res.data["status"], "assigned")
        self.assertEqual(res.data["order_number"], "DRY000888")
        self.assertEqual(res.data["delivery_agent_id"], self.agent_1.id)
        self.assertEqual(res.data["delivery_agent"]["username"], self.agent_user_1.username)
        self.assertEqual(res.data["order"]["customer_name"], "Deepak Menon")
        self.assertEqual(res.data["order"]["pickup_city"], "Kochi")

    # 3. Shop Admin cannot retrieve another shop's task (returns 404)
    def test_shop_admin_cannot_retrieve_another_shops_task_returns_404(self):
        order_2 = self.create_order(self.shop_2)
        task_2 = self.create_task(order_2, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.get(f"/api/shop-admin/delivery-tasks/{task_2.id}/")
        self.assertEqual(res.status_code, 404)

    # 4. Filter tasks by type, status, agent ID, and assignment state
    def test_filter_tasks_by_type_status_agent_and_assignment_state(self):
        order = self.create_order(self.shop_1)
        task_pickup = self.create_task(order, task_type="pickup", status="unassigned")
        task_delivery = self.create_task(
            order,
            task_type="delivery",
            status="assigned",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)

        # Filter by task_type
        res_pickup = self.client.get("/api/shop-admin/delivery-tasks/?task_type=pickup")
        results = res_pickup.data.get("results", res_pickup.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], task_pickup.id)

        res_delivery = self.client.get("/api/shop-admin/delivery-tasks/?task_type=delivery")
        results_del = res_delivery.data.get("results", res_delivery.data)
        self.assertEqual(len(results_del), 1)
        self.assertEqual(results_del[0]["id"], task_delivery.id)

        # Filter by status
        res_unassigned = self.client.get("/api/shop-admin/delivery-tasks/?status=unassigned")
        self.assertEqual(len(res_unassigned.data.get("results", res_unassigned.data)), 1)

        # Filter by is_assigned
        res_assigned_true = self.client.get("/api/shop-admin/delivery-tasks/?is_assigned=true")
        self.assertEqual(len(res_assigned_true.data.get("results", res_assigned_true.data)), 1)
        self.assertEqual(res_assigned_true.data.get("results", res_assigned_true.data)[0]["id"], task_delivery.id)

        res_assigned_false = self.client.get("/api/shop-admin/delivery-tasks/?is_assigned=false")
        self.assertEqual(len(res_assigned_false.data.get("results", res_assigned_false.data)), 1)
        self.assertEqual(res_assigned_false.data.get("results", res_assigned_false.data)[0]["id"], task_pickup.id)

        # Filter by delivery_agent_id
        res_by_agent = self.client.get(f"/api/shop-admin/delivery-tasks/?delivery_agent_id={self.agent_1.id}")
        self.assertEqual(len(res_by_agent.data.get("results", res_by_agent.data)), 1)
        self.assertEqual(res_by_agent.data.get("results", res_by_agent.data)[0]["id"], task_delivery.id)

    # 5. Search tasks by order number and customer details
    def test_search_tasks_by_order_number_and_customer_details(self):
        order_custom = self.create_order(self.shop_1, order_number="SPECIAL-SEARCH-001")
        task_search = self.create_task(order_custom, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)

        res_search_num = self.client.get("/api/shop-admin/delivery-tasks/?search=SPECIAL-SEARCH")
        results = res_search_num.data.get("results", res_search_num.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], task_search.id)

        res_search_name = self.client.get("/api/shop-admin/delivery-tasks/?search=Deepak")
        self.assertTrue(len(res_search_name.data.get("results", res_search_name.data)) >= 1)

    # 6. Unauthorized and ineligible roles rejected
    def test_unauthorized_and_ineligible_roles_rejected_from_tasks(self):
        # 1. Unauthenticated -> 401
        res_unauth = self.client.get("/api/shop-admin/delivery-tasks/")
        self.assertEqual(res_unauth.status_code, 401)

        # 2. Customer -> 403
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(self.client.get("/api/shop-admin/delivery-tasks/").status_code, 403)

        # 3. Delivery Agent -> 403
        self.client.force_authenticate(user=self.agent_user_1)
        self.assertEqual(self.client.get("/api/shop-admin/delivery-tasks/").status_code, 403)

        # 4. Platform Admin -> 403
        self.client.force_authenticate(user=self.platform_admin)
        self.assertEqual(self.client.get("/api/shop-admin/delivery-tasks/").status_code, 403)

        # 5. Unapproved Shop Admin -> 403
        self.client.force_authenticate(user=self.unapproved_shop_admin)
        self.assertEqual(self.client.get("/api/shop-admin/delivery-tasks/").status_code, 403)

        # 6. Unlinked Shop Admin -> 403
        self.client.force_authenticate(user=self.unlinked_shop_admin)
        self.assertEqual(self.client.get("/api/shop-admin/delivery-tasks/").status_code, 403)

    # 7. Assign eligible active online agent successfully
    def test_assign_eligible_active_online_agent_successfully(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_1.id},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "assigned")
        self.assertEqual(res.data["delivery_agent_id"], self.agent_1.id)

        task.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        self.assertEqual(task.delivery_agent, self.agent_1)

    # 8. Assign eligible active offline agent successfully (advance scheduling)
    def test_assign_eligible_active_offline_agent_successfully(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.assertFalse(self.agent_offline.is_online)
        self.assertTrue(self.agent_offline.is_active)

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_offline.id},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "assigned")
        self.assertEqual(res.data["delivery_agent_id"], self.agent_offline.id)

        task.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        self.assertEqual(task.delivery_agent, self.agent_offline)

    # 9. Assignment with valid scheduled_at
    def test_assignment_with_valid_scheduled_at(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")
        future_time = timezone.now() + timedelta(hours=3)

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {
                "delivery_agent_id": self.agent_1.id,
                "scheduled_at": future_time.isoformat(),
            },
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)

        task.refresh_from_db()
        self.assertIsNotNone(task.scheduled_at)
        self.assertEqual(task.delivery_agent, self.agent_1)

    # 10. Reassignment omitting scheduled_at preserves existing scheduled time
    def test_reassignment_omitting_scheduled_at_preserves_existing_schedule(self):
        order = self.create_order(self.shop_1)
        existing_schedule = timezone.now() + timedelta(hours=5)
        task = self.create_task(
            order,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
            scheduled_at=existing_schedule,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_offline.id},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)

        task.refresh_from_db()
        self.assertEqual(task.delivery_agent, self.agent_offline)
        self.assertIsNotNone(task.scheduled_at)
        # Verify preserved
        self.assertEqual(task.scheduled_at.year, existing_schedule.year)
        self.assertEqual(task.scheduled_at.minute, existing_schedule.minute)

    # 11. Reassignment before work starts succeeds
    def test_successful_reassignment_before_work_starts(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(
            order,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_offline.id},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["delivery_agent_id"], self.agent_offline.id)

        task.refresh_from_db()
        self.assertEqual(task.delivery_agent, self.agent_offline)

    # 12. Cross-shop agent assignment rejected with 400
    def test_reject_cross_shop_agent_assignment_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_shop2.id},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("delivery_agent_id", res.data)

        task.refresh_from_db()
        self.assertIsNone(task.delivery_agent)

    # 13. Inactive delivery agent profile rejected with 400
    def test_reject_inactive_delivery_agent_assignment_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_inactive.id},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("delivery_agent_id", res.data)

    # 14. Inactive user account delivery agent rejected with 400
    def test_reject_inactive_user_account_agent_assignment_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_with_inactive_user.id},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("delivery_agent_id", res.data)

    # 15. Completed and cancelled tasks cannot be assigned
    def test_reject_assignment_on_terminal_tasks_400(self):
        for term_status in ["completed", "cancelled"]:
            with self.subTest(status=term_status):
                order = self.create_order(self.shop_1)
                task = self.create_task(
                    order,
                    task_type="pickup",
                    status=term_status,
                )
                self.client.force_authenticate(user=self.shop_admin_1)
                res = self.client.post(
                    f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
                    {"delivery_agent_id": self.agent_1.id},
                    format="json",
                )
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn("status", res.data)

    def test_reassign_failed_task_by_shop_admin_succeeds(self):
        user_2 = User.objects.create_user(
            username="reassign_agent_2",
            email="reassign2@example.com",
            password=self.password,
            role="delivery_agent",
            phone_number="+919876543224",
        )
        agent_2 = DeliveryAgent.objects.create(
            user=user_2,
            shop=self.shop_1,
            shift_starts_at=time(8),
            shift_ends_at=time(20),
            is_active=True,
            is_online=True,
        )

        order = self.create_order(self.shop_1, order_status="ready")
        task = self.create_task(
            order,
            task_type="delivery",
            status="failed",
            delivery_agent=self.agent_1,
        )
        task.failure_reason = "Customer was not home."
        task.save(update_fields=["failure_reason"])

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": agent_2.id},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "assigned")
        self.assertEqual(res.data["delivery_agent"]["id"], agent_2.id)
        self.assertEqual(res.data["failure_reason"], "")

        task.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        self.assertEqual(task.delivery_agent, agent_2)
        self.assertEqual(task.failure_reason, "")
        self.assertEqual(task.order.order_status, "ready")

    # 16. Tasks associated with terminal orders cannot be assigned
    def test_reject_assignment_when_order_is_terminal_400(self):
        order_cancelled = self.create_order(self.shop_1, order_status="cancelled")
        task = self.create_task(order_cancelled, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_1.id},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("order", res.data)

    # 17. in_progress tasks cannot be reassigned
    def test_reject_reassignment_when_task_is_in_progress_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(
            order,
            task_type="pickup",
            status="in_progress",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.agent_offline.id},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("status", res.data)

    # 18. Invalid or past scheduled_at rejected with 400
    def test_reject_invalid_or_old_scheduled_at_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)

        # 1. Days in the past
        past_time_days = timezone.now() - timedelta(days=2)
        res_days = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {
                "delivery_agent_id": self.agent_1.id,
                "scheduled_at": past_time_days.isoformat(),
            },
            format="json",
        )
        self.assertEqual(res_days.status_code, 400, res_days.data)
        self.assertIn("scheduled_at", res_days.data)

        # 2. Minutes in the past (previously permitted under 1-hour tolerance, now strictly rejected)
        past_time_mins = timezone.now() - timedelta(minutes=15)
        res_mins = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {
                "delivery_agent_id": self.agent_1.id,
                "scheduled_at": past_time_mins.isoformat(),
            },
            format="json",
        )
        self.assertEqual(res_mins.status_code, 400, res_mins.data)
        self.assertIn("scheduled_at", res_mins.data)

        # 3. Malformed date string
        res_malformed = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {
                "delivery_agent_id": self.agent_1.id,
                "scheduled_at": "not-a-valid-datetime",
            },
            format="json",
        )
        self.assertEqual(res_malformed.status_code, 400, res_malformed.data)
        self.assertIn("scheduled_at", res_malformed.data)

    # 19. Unexpected fields or nonexistent agent ID rejected with 400
    def test_reject_unexpected_fields_or_nonexistent_agent_id_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)

        # Nonexistent agent
        res_nonexist = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": 999999},
            format="json",
        )
        self.assertEqual(res_nonexist.status_code, 400)
        self.assertIn("delivery_agent_id", res_nonexist.data)

        # Unexpected fields
        res_unexpected = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {
                "delivery_agent_id": self.agent_1.id,
                "status": "completed",
                "task_type": "delivery",
            },
            format="json",
        )
        self.assertEqual(res_unexpected.status_code, 400)
        self.assertIn("status", res_unexpected.data)
        self.assertIn("task_type", res_unexpected.data)

    # 20. Another shop's task cannot be assigned (returns 404)
    def test_cross_shop_task_assignment_returns_404(self):
        order_2 = self.create_order(self.shop_2)
        task_2 = self.create_task(order_2, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task_2.id}/assign/",
            {"delivery_agent_id": self.agent_1.id},
            format="json",
        )
        self.assertEqual(res.status_code, 404)

    # 21. Successful unassignment before work starts
    def test_successful_unassignment_before_work_starts(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(
            order,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "unassigned")
        self.assertIsNone(res.data["delivery_agent"])

        task.refresh_from_db()
        self.assertEqual(task.status, "unassigned")
        self.assertIsNone(task.delivery_agent)

    # 22. Unassignment preserves existing scheduled_at
    def test_unassignment_preserves_existing_scheduled_at(self):
        order = self.create_order(self.shop_1)
        scheduled_time = timezone.now() + timedelta(hours=4)
        task = self.create_task(
            order,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
            scheduled_at=scheduled_time,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 200, res.data)

        task.refresh_from_db()
        self.assertIsNone(task.delivery_agent)
        self.assertEqual(task.status, "unassigned")
        self.assertIsNotNone(task.scheduled_at)

    # 23. Unassignment of already unassigned task is safe and idempotent
    def test_unassignment_of_already_unassigned_task_is_safe_and_idempotent(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "unassigned")
        self.assertIsNone(res.data["delivery_agent"])

    # 24. Terminal tasks cannot be unassigned
    def test_reject_unassignment_on_terminal_tasks_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="cancelled")

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("status", res.data)

    # 25. in_progress tasks cannot be unassigned
    def test_reject_unassignment_when_task_is_in_progress_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(
            order,
            task_type="pickup",
            status="in_progress",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("status", res.data)

    # 26. Tasks associated with terminal orders cannot be unassigned
    def test_reject_unassignment_when_order_is_terminal_400(self):
        order = self.create_order(self.shop_1, order_status="cancelled")
        task = self.create_task(
            order,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("order", res.data)

    # 27. Cross-shop unassignment returns 404
    def test_cross_shop_unassignment_returns_404(self):
        order_2 = self.create_order(self.shop_2)
        task_2 = self.create_task(
            order_2,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_shop2,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(f"/api/shop-admin/delivery-tasks/{task_2.id}/unassign/", {}, format="json")
        self.assertEqual(res.status_code, 404)

    # 28. Unassignment rejects unexpected body fields
    def test_unassignment_rejects_unexpected_body_fields_400(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(
            order,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
        )

        self.client.force_authenticate(user=self.shop_admin_1)
        res = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/unassign/",
            {"force": True},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("force", res.data)


class DeliveryAgentTaskWorkflowTests(APITestCase):

    def setUp(self):
        self.password = "StrongPassword123!"

        # Shop 1 & Admin
        self.shop_admin_1 = User.objects.create_user(
            username="wf_shop_admin_1",
            email="wf_shop_admin_1@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop_1 = Shop.objects.create(
            shop_admin=self.shop_admin_1,
            shop_name="Express Laundry",
            contact_number="9876543201",
            address_line="100 Express Road",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )

        # Shop 2 & Admin
        self.shop_admin_2 = User.objects.create_user(
            username="wf_shop_admin_2",
            email="wf_shop_admin_2@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop_2 = Shop.objects.create(
            shop_admin=self.shop_admin_2,
            shop_name="Clean Wave",
            contact_number="9876543202",
            address_line="200 Wave Street",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )

        # Customer & Platform Admin
        self.customer = User.objects.create_user(
            username="wf_customer",
            email="wf_customer@example.com",
            first_name="Deepak",
            last_name="Menon",
            phone_number="9876543299",
            password=self.password,
            role="customer",
        )
        self.platform_admin = User.objects.create_user(
            username="wf_plat_admin",
            email="wf_plat_admin@example.com",
            password=self.password,
            role="platform_admin",
        )

        # Agent 1 (Active, online, shop 1)
        self.agent_user_1 = User.objects.create_user(
            username="wf_agent_1",
            email="wf_agent_1@example.com",
            first_name="Rahul",
            last_name="Nair",
            phone_number="9876543210",
            password=self.password,
            role="delivery_agent",
        )
        self.agent_1 = DeliveryAgent.objects.create(
            user=self.agent_user_1,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=True,
        )

        # Agent 2 (Active, online, shop 1 - peer agent)
        self.agent_user_2 = User.objects.create_user(
            username="wf_agent_2",
            email="wf_agent_2@example.com",
            first_name="Sanjay",
            last_name="Verma",
            phone_number="9876543211",
            password=self.password,
            role="delivery_agent",
        )
        self.agent_2 = DeliveryAgent.objects.create(
            user=self.agent_user_2,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=True,
        )

        # Inactive Agent Profile
        self.agent_user_inactive = User.objects.create_user(
            username="wf_agent_inact",
            email="wf_agent_inact@example.com",
            password=self.password,
            phone_number="+919876543228",
            role="delivery_agent",
        )
        self.agent_inactive = DeliveryAgent.objects.create(
            user=self.agent_user_inactive,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=False,
            is_online=False,
        )

        # Active Profile with Inactive User Account
        self.agent_user_user_inactive = User.objects.create_user(
            username="wf_agent_user_inact",
            email="wf_agent_user_inact@example.com",
            password=self.password,
            phone_number="+919876543229",
            role="delivery_agent",
            is_active=False,
        )
        self.agent_with_inactive_user = DeliveryAgent.objects.create(
            user=self.agent_user_user_inactive,
            shop=self.shop_1,
            shift_starts_at=time(9),
            shift_ends_at=time(18),
            is_active=True,
            is_online=False,
        )

    def create_order(self, shop=None, order_status="placed", order_number=None):
        shop = shop or self.shop_1
        order = Order.objects.create(
            customer=self.customer,
            shop=shop,
            pickup_address_line="Flat 4B, Riverview Apartments",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            note="Ring bell twice",
            total_amount=Decimal("150.00"),
            order_status=order_status,
            payment_status="pending",
        )
        if order_number:
            order.order_number = order_number
            order.save(update_fields=["order_number"])
        return order

    def create_task(self, order, task_type="pickup", status="unassigned", delivery_agent=None, scheduled_at=None):
        task = DeliveryTask.objects.filter(order=order, task_type=task_type).first()
        if not task:
            return DeliveryTask.objects.create(
                order=order,
                task_type=task_type,
                status=status,
                delivery_agent=delivery_agent,
                scheduled_at=scheduled_at,
            )
        task.status = status
        task.delivery_agent = delivery_agent
        task.scheduled_at = scheduled_at
        task.save()
        return task

    # ==========================================
    # Access Control Tests
    # ==========================================

    def test_agent_can_list_only_own_assigned_tasks(self):
        order_1 = self.create_order(self.shop_1)
        task_1 = self.create_task(order_1, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        order_2 = self.create_order(self.shop_1)
        task_2 = self.create_task(order_2, task_type="delivery", status="assigned", delivery_agent=self.agent_1)

        # Peer agent task
        order_3 = self.create_order(self.shop_1)
        task_3 = self.create_task(order_3, task_type="pickup", status="assigned", delivery_agent=self.agent_2)

        # Unassigned task
        order_4 = self.create_order(self.shop_1)
        task_4 = self.create_task(order_4, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.get("/api/delivery-agent/delivery-tasks/")
        self.assertEqual(res.status_code, 200)

        # Handle pagination or flat list
        tasks_data = res.data["results"] if "results" in res.data else res.data
        task_ids = {t["id"] for t in tasks_data}
        self.assertEqual(task_ids, {task_1.id, task_2.id})
        self.assertNotIn(task_3.id, task_ids)
        self.assertNotIn(task_4.id, task_ids)

    def test_agent_can_retrieve_own_assigned_task_with_sanitized_fields(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.get(f"/api/delivery-agent/delivery-tasks/{task.id}/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["id"], task.id)
        self.assertEqual(res.data["task_type"], "pickup")
        self.assertEqual(res.data["status"], "assigned")

        # Check sanitized order fields
        order_data = res.data["order"]
        self.assertEqual(order_data["order_number"], order.order_number)
        self.assertEqual(order_data["customer_name"], "Deepak Menon")
        self.assertEqual(order_data["customer_phone"], "9876543299")
        self.assertEqual(order_data["pickup_address_line"], "Flat 4B, Riverview Apartments")
        self.assertEqual(order_data["pickup_city"], "Kochi")
        self.assertEqual(order_data["note"], "Ring bell twice")

        # Ensure sensitive data is not exposed
        self.assertNotIn("customer_email", order_data)
        self.assertNotIn("total_amount", order_data)
        self.assertNotIn("payment_status", order_data)
        self.assertNotIn("rejection_reason", order_data)

        # Check shop details
        shop_data = res.data["shop"]
        self.assertEqual(shop_data["shop_name"], "Express Laundry")
        self.assertEqual(shop_data["contact_number"], "9876543201")
        self.assertEqual(shop_data["address_line"], "100 Express Road")

    def test_another_agents_task_returns_404_for_detail_and_actions(self):
        order = self.create_order(self.shop_1)
        task_peer = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_2)

        self.client.force_authenticate(user=self.agent_user_1)

        # Detail
        res_get = self.client.get(f"/api/delivery-agent/delivery-tasks/{task_peer.id}/")
        self.assertEqual(res_get.status_code, 404)

        # Start
        res_start = self.client.post(f"/api/delivery-agent/delivery-tasks/{task_peer.id}/start/")
        self.assertEqual(res_start.status_code, 404)

        # Complete
        res_complete = self.client.post(f"/api/delivery-agent/delivery-tasks/{task_peer.id}/complete/")
        self.assertEqual(res_complete.status_code, 404)

    def test_unauthenticated_and_ineligible_roles_denied(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        # Unauthenticated -> 401
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get("/api/delivery-agent/delivery-tasks/").status_code, 401)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/").status_code, 401)

        # Customer -> 403
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(self.client.get("/api/delivery-agent/delivery-tasks/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/").status_code, 403)

        # Shop Admin -> 403
        self.client.force_authenticate(user=self.shop_admin_1)
        self.assertEqual(self.client.get("/api/delivery-agent/delivery-tasks/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/").status_code, 403)

        # Platform Admin -> 403
        self.client.force_authenticate(user=self.platform_admin)
        self.assertEqual(self.client.get("/api/delivery-agent/delivery-tasks/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/").status_code, 403)

    def test_inactive_agent_profile_and_inactive_user_denied(self):
        order = self.create_order(self.shop_1)
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_inactive)

        # Inactive profile
        self.client.force_authenticate(user=self.agent_user_inactive)
        self.assertEqual(self.client.get("/api/delivery-agent/delivery-tasks/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/").status_code, 403)

        # Inactive user account
        self.client.force_authenticate(user=self.agent_user_user_inactive)
        self.assertIn(self.client.get("/api/delivery-agent/delivery-tasks/").status_code, [401, 403])

    def test_unassigned_tasks_return_404_on_detail_and_actions(self):
        order = self.create_order(self.shop_1)
        task_unassigned = self.create_task(order, task_type="pickup", status="unassigned")

        self.client.force_authenticate(user=self.agent_user_1)
        self.assertEqual(self.client.get(f"/api/delivery-agent/delivery-tasks/{task_unassigned.id}/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task_unassigned.id}/start/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/delivery-agent/delivery-tasks/{task_unassigned.id}/complete/").status_code, 404)

    def test_filter_tasks_by_type_status_and_scheduled_date(self):
        target_date = timezone.localdate() + timedelta(days=1)
        order_1 = self.create_order(self.shop_1)
        task_1 = self.create_task(
            order_1,
            task_type="pickup",
            status="assigned",
            delivery_agent=self.agent_1,
            scheduled_at=timezone.now() + timedelta(days=1),
        )

        order_2 = self.create_order(self.shop_1)
        task_2 = self.create_task(
            order_2,
            task_type="delivery",
            status="in_progress",
            delivery_agent=self.agent_1,
            scheduled_at=timezone.now() + timedelta(days=5),
        )

        self.client.force_authenticate(user=self.agent_user_1)

        # Filter by task_type
        res_type = self.client.get("/api/delivery-agent/delivery-tasks/?task_type=pickup")
        items = res_type.data["results"] if "results" in res_type.data else res_type.data
        self.assertEqual([t["id"] for t in items], [task_1.id])

        # Filter by status
        res_status = self.client.get("/api/delivery-agent/delivery-tasks/?status=in_progress")
        items_st = res_status.data["results"] if "results" in res_status.data else res_status.data
        self.assertEqual([t["id"] for t in items_st], [task_2.id])

        # Filter by scheduled_date
        res_date = self.client.get(f"/api/delivery-agent/delivery-tasks/?scheduled_date={target_date.isoformat()}")
        items_dt = res_date.data["results"] if "results" in res_date.data else res_date.data
        self.assertEqual([t["id"] for t in items_dt], [task_1.id])

    # ==========================================
    # Start Action Tests
    # ==========================================

    def test_start_assigned_pickup_task_transitions_task_and_order_to_pickup_scheduled(self):
        order = self.create_order(self.shop_1, order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "in_progress")

        task.refresh_from_db()
        self.assertEqual(task.status, "in_progress")

        order.refresh_from_db()
        self.assertEqual(order.order_status, "pickup_scheduled")

        # Verify OrderStatusHistory
        history = order.status_history.order_by("created_at")
        self.assertTrue(history.filter(status="pickup_scheduled").exists())

    def test_start_assigned_delivery_task_keeps_order_status_ready(self):
        order = self.create_order(self.shop_1, order_status="ready")
        task = self.create_task(order, task_type="delivery", status="assigned", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "in_progress")

        task.refresh_from_db()
        self.assertEqual(task.status, "in_progress")

        order.refresh_from_db()
        self.assertEqual(order.order_status, "ready")

    def test_task_with_no_schedule_can_start_at_any_time(self):
        order = self.create_order(self.shop_1, order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1, scheduled_at=None)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "in_progress")

    def test_future_scheduled_task_cannot_start_early_400(self):
        order = self.create_order(self.shop_1, order_status="accepted")
        future_time = timezone.now() + timedelta(hours=3)
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1, scheduled_at=future_time)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("scheduled_at", res.data)

        task.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        order.refresh_from_db()
        self.assertEqual(order.order_status, "accepted")

    def test_scheduled_task_can_start_when_scheduled_time_arrived(self):
        order = self.create_order(self.shop_1, order_status="accepted")
        past_time = timezone.now() - timedelta(minutes=10)
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1, scheduled_at=past_time)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "in_progress")

    def test_cannot_start_non_assigned_tasks_400(self):
        self.client.force_authenticate(user=self.agent_user_1)

        for non_assigned_status in ["in_progress", "completed", "failed", "cancelled"]:
            with self.subTest(status=non_assigned_status):
                order = self.create_order(self.shop_1, order_status="accepted")
                task = self.create_task(order, task_type="pickup", status=non_assigned_status, delivery_agent=self.agent_1)
                res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn("status", res.data)

    def test_start_rejected_if_order_is_terminal_400(self):
        self.client.force_authenticate(user=self.agent_user_1)

        for term_status in ["cancelled", "rejected", "delivered"]:
            with self.subTest(term_status=term_status):
                order = self.create_order(self.shop_1, order_status=term_status)
                task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)
                res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn("order", res.data)

    def test_start_pickup_rejected_if_order_not_accepted_or_pickup_scheduled_400(self):
        self.client.force_authenticate(user=self.agent_user_1)

        for bad_status in ["placed", "processing", "ready"]:
            with self.subTest(bad_status=bad_status):
                order = self.create_order(self.shop_1, order_status=bad_status)
                task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)
                res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn("order_status", res.data)

    def test_start_delivery_rejected_if_order_not_ready_400(self):
        self.client.force_authenticate(user=self.agent_user_1)

        for bad_status in ["placed", "accepted", "picked_up", "processing"]:
            with self.subTest(bad_status=bad_status):
                order = self.create_order(self.shop_1, order_status=bad_status)
                task = self.create_task(order, task_type="delivery", status="assigned", delivery_agent=self.agent_1)
                res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn("order_status", res.data)

    def test_start_rejects_unexpected_body_payload_400(self):
        order = self.create_order(self.shop_1, order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/start/",
            {"extra_field": "disallowed"},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("extra_field", res.data)

    # ==========================================
    # Complete Action Tests
    # ==========================================

    def test_complete_pickup_task_transitions_task_and_order_to_picked_up(self):
        order = self.create_order(self.shop_1, order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "completed")
        self.assertIsNotNone(res.data["completed_at"])

        task.refresh_from_db()
        self.assertEqual(task.status, "completed")
        self.assertIsNotNone(task.completed_at)

        order.refresh_from_db()
        self.assertEqual(order.order_status, "picked_up")

        # Verify OrderStatusHistory
        history = order.status_history.order_by("created_at")
        self.assertTrue(history.filter(status="picked_up").exists())

    def test_complete_delivery_task_transitions_task_and_order_to_delivered(self):
        order = self.create_order(self.shop_1, order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)

        # 1. Delivery completion without OTP is rejected
        res_no_otp = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res_no_otp.status_code, 400, res_no_otp.data)
        self.assertIn("otp", res_no_otp.data)

        # 2. Request OTP
        res_req = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_req.status_code, 200, res_req.data)
        self.assertIn("expires_at", res_req.data)

        # Extract generated OTP code from outbox or DB record
        self.assertTrue(len(mail.outbox) > 0)
        otp_match = re.search(r"\b\d{6}\b", mail.outbox[-1].body)
        self.assertIsNotNone(otp_match)
        otp = otp_match.group()

        # 3. Complete delivery with valid OTP
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": otp},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "completed")
        self.assertIsNotNone(res.data["completed_at"])

        task.refresh_from_db()
        self.assertEqual(task.status, "completed")
        self.assertIsNotNone(task.completed_at)

        order.refresh_from_db()
        self.assertEqual(order.order_status, "delivered")

        # Verify OrderStatusHistory
        history = order.status_history.order_by("created_at")
        self.assertTrue(history.filter(status="delivered").exists())


    def test_complete_without_starting_rejected_400(self):
        order = self.create_order(self.shop_1, order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="assigned", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("status", res.data)

        task.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        self.assertIsNone(task.completed_at)

    def test_repeated_completion_rejected_400(self):
        order = self.create_order(self.shop_1, order_status="picked_up")
        task = self.create_task(order, task_type="pickup", status="completed", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("status", res.data)

    def test_complete_rejected_if_order_is_terminal_400(self):
        self.client.force_authenticate(user=self.agent_user_1)

        for term_status in ["cancelled", "rejected", "delivered"]:
            with self.subTest(term_status=term_status):
                order = self.create_order(self.shop_1, order_status=term_status)
                task = self.create_task(order, task_type="pickup", status="in_progress", delivery_agent=self.agent_1)
                res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
                self.assertEqual(res.status_code, 400, res.data)
                self.assertIn("order", res.data)

    def test_complete_pickup_rejected_if_order_not_pickup_scheduled_400(self):
        order = self.create_order(self.shop_1, order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="in_progress", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("order_status", res.data)

    def test_complete_delivery_rejected_if_order_not_ready_400(self):
        order = self.create_order(self.shop_1, order_status="processing")
        task = self.create_task(order, task_type="delivery", status="in_progress", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "123456"},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("order_status", res.data)


    def test_complete_rejects_unexpected_body_payload_400(self):
        order = self.create_order(self.shop_1, order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "123456"},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("otp", res.data)

    def test_atomic_rollback_if_order_transition_fails(self):
        order = self.create_order(self.shop_1, order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress", delivery_agent=self.agent_1)

        self.client.force_authenticate(user=self.agent_user_1)

        with patch.object(Order, "transition_to", side_effect=ValidationError("Mock order transition failure")):
            res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
            self.assertEqual(res.status_code, 400, res.data)

        task.refresh_from_db()
        self.assertEqual(task.status, "in_progress")
        self.assertIsNone(task.completed_at)
        order.refresh_from_db()
        self.assertEqual(order.order_status, "pickup_scheduled")


class DeliveryAgentConcurrencyAndRegressionTests(APITestCase):
    """
    Focused regression and lock-order tests for customer cancellation vs.
    delivery agent task actions.
    """

    def setUp(self):
        self.password = "StrongPassword123!"

        self.shop_admin = User.objects.create_user(
            username="conc_shop_admin",
            email="conc_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop = Shop.objects.create(
            shop_admin=self.shop_admin,
            shop_name="Concurrency Safe Cleaners",
            contact_number="9876543210",
            address_line="100 Parallel Ave",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )
        self.customer = User.objects.create_user(
            username="conc_customer",
            email="conc_cust@example.com",
            password=self.password,
            role="customer",
        )
        self.agent_user = User.objects.create_user(
            username="conc_agent",
            email="conc_agent@example.com",
            password=self.password,
            phone_number="+919876543230",
            role="delivery_agent",
        )
        self.agent = DeliveryAgent.objects.create(
            user=self.agent_user,
            shop=self.shop,
            shift_starts_at=time(8),
            shift_ends_at=time(20),
            is_online=True,
        )

    def create_order(self, order_status="accepted"):
        return Order.objects.create(
            customer=self.customer,
            shop=self.shop,
            pickup_address_line="Flat 1A, River Road",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            total_amount=Decimal("150.00"),
            order_status=order_status,
            payment_status="pending",
        )

    def create_task(self, order, task_type="pickup", status="assigned", delivery_agent=None):
        agent = delivery_agent or self.agent
        task = DeliveryTask.objects.filter(order=order, task_type=task_type).first()
        if not task:
            return DeliveryTask.objects.create(
                order=order,
                task_type=task_type,
                status=status,
                delivery_agent=agent,
            )
        task.status = status
        task.delivery_agent = agent
        task.save()
        return task

    def test_customer_cancellation_while_pickup_task_is_assigned_then_agent_start_blocked_400(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned")

        # Customer cancels
        self.client.force_authenticate(user=self.customer)
        res_cancel = self.client.post(f"/api/orders/{order.id}/cancel/")
        self.assertEqual(res_cancel.status_code, 200)
        self.assertEqual(res_cancel.data["order_status"], "cancelled")

        order.refresh_from_db()
        task.refresh_from_db()
        self.assertEqual(order.order_status, "cancelled")
        self.assertEqual(task.status, "cancelled")

        # Agent attempts to start cancelled task
        self.client.force_authenticate(user=self.agent_user)
        res_start = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res_start.status_code, 400)
        self.assertIn("status", res_start.data)

        # Invariant check: remains cancelled
        task.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(task.status, "cancelled")
        self.assertEqual(order.order_status, "cancelled")

    def test_agent_start_pickup_then_customer_cancellation_blocked_400(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned")

        # Agent starts task
        self.client.force_authenticate(user=self.agent_user)
        res_start = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res_start.status_code, 200)
        self.assertEqual(res_start.data["status"], "in_progress")

        task.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(task.status, "in_progress")
        self.assertEqual(order.order_status, "pickup_scheduled")

        # Customer tries to cancel
        self.client.force_authenticate(user=self.customer)
        res_cancel = self.client.post(f"/api/orders/{order.id}/cancel/")
        self.assertEqual(res_cancel.status_code, 400)
        self.assertIn("in progress", str(res_cancel.data).lower())

        # Invariant check: remains in_progress and pickup_scheduled
        task.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(task.status, "in_progress")
        self.assertEqual(order.order_status, "pickup_scheduled")

    def test_agent_start_when_order_already_cancelled_blocked_400(self):
        order = self.create_order(order_status="cancelled")
        task = self.create_task(order, task_type="pickup", status="assigned")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res.status_code, 400)
        self.assertIn("order", res.data)

    def test_agent_complete_pickup_when_order_already_cancelled_blocked_400(self):
        order = self.create_order(order_status="cancelled")
        task = self.create_task(order, task_type="pickup", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res.status_code, 400)
        self.assertIn("order", res.data)

    def test_repeated_agent_start_calls_fail_with_400(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned")

        self.client.force_authenticate(user=self.agent_user)
        res_1 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res_1.status_code, 200)

        # Repeated start
        res_2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res_2.status_code, 400)
        self.assertIn("status", res_2.data)

    def test_repeated_agent_complete_calls_fail_with_400(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        res_1 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res_1.status_code, 200)

        # Repeated complete
        res_2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res_2.status_code, 400)
        self.assertIn("status", res_2.data)

    def test_atomic_rollback_on_agent_start_if_order_transition_fails(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned")

        self.client.force_authenticate(user=self.agent_user)
        with patch.object(Order, "transition_to", side_effect=ValidationError("Mock transition fail")):
            res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
            self.assertEqual(res.status_code, 400)

        task.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        self.assertEqual(order.order_status, "accepted")

    def test_agent_start_returns_409_on_deadlock_conflict(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="assigned")

        self.client.force_authenticate(user=self.agent_user)
        with patch.object(Order.objects, "select_for_update", side_effect=OperationalError("deadlock detected")):
            res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
            self.assertEqual(res.status_code, 409)
            self.assertIn("concurrent update conflict", res.data["detail"].lower())

    def test_agent_complete_returns_409_on_deadlock_conflict(self):
        order = self.create_order(order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        with patch.object(Order.objects, "select_for_update", side_effect=OperationalError("deadlock detected")):
            res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
            self.assertEqual(res.status_code, 409)
            self.assertIn("concurrent update conflict", res.data["detail"].lower())

    def test_customer_cancel_returns_409_on_deadlock_conflict(self):
        order = self.create_order(order_status="accepted")
        self.create_task(order, task_type="pickup", status="assigned")

        self.client.force_authenticate(user=self.customer)
        with patch.object(Order.objects, "select_for_update", side_effect=OperationalError("deadlock detected")):
            res = self.client.post(f"/api/orders/{order.id}/cancel/")
            self.assertEqual(res.status_code, 409)
            self.assertIn("concurrent update conflict", res.data["detail"].lower())

    def test_shop_admin_assign_returns_409_on_deadlock_conflict(self):
        order = self.create_order(order_status="accepted")
        task = self.create_task(order, task_type="pickup", status="unassigned", delivery_agent=None)

        self.client.force_authenticate(user=self.shop_admin)
        with patch.object(Order.objects, "select_for_update", side_effect=OperationalError("deadlock detected")):
            res = self.client.post(
                f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
                {"delivery_agent_id": self.agent.id},
                format="json",
            )
            self.assertEqual(res.status_code, 409)
            self.assertIn("concurrent update conflict", res.data["detail"].lower())


class DeliveryAgentPostgresConcurrencyTests(APITransactionTestCase):
    """
    Real multi-threaded concurrency tests executing against PostgreSQL
    with real connections, transactions, and row-level locking.
    """

    def setUp(self):
        self.password = "StrongPassword123!"

        self.shop_admin = User.objects.create_user(
            username="pg_conc_admin",
            email="pg_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop = Shop.objects.create(
            shop_admin=self.shop_admin,
            shop_name="PG Concurrency Cleaners",
            contact_number="9876543210",
            address_line="200 Concurrency Road",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )
        self.customer = User.objects.create_user(
            username="pg_conc_customer",
            email="pg_cust@example.com",
            password=self.password,
            role="customer",
        )
        self.agent_user = User.objects.create_user(
            username="pg_conc_agent",
            email="pg_agent@example.com",
            password=self.password,
            phone_number="+919876543231",
            role="delivery_agent",
        )
        self.agent = DeliveryAgent.objects.create(
            user=self.agent_user,
            shop=self.shop,
            shift_starts_at=time(8),
            shift_ends_at=time(20),
            is_online=True,
        )

    def test_concurrent_customer_cancel_and_agent_start_race(self):
        order = Order.objects.create(
            customer=self.customer,
            shop=self.shop,
            pickup_address_line="Flat 1A, River Road",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            total_amount=Decimal("150.00"),
            order_status="accepted",
            payment_status="pending",
        )
        task = order.delivery_tasks.filter(task_type="pickup").first()
        if not task:
            task = DeliveryTask.objects.create(
                order=order,
                task_type="pickup",
                status="assigned",
                delivery_agent=self.agent,
            )
        else:
            task.status = "assigned"
            task.delivery_agent = self.agent
            task.save()

        results = {}
        barrier = threading.Barrier(2)

        def customer_thread():
            try:
                client = APIClient()
                client.force_authenticate(user=self.customer)
                barrier.wait(timeout=5)
                res = client.post(f"/api/orders/{order.id}/cancel/")
                results["customer"] = res.status_code
            except Exception as e:
                results["customer_error"] = str(e)
            finally:
                connections.close_all()

        def agent_thread():
            try:
                client = APIClient()
                client.force_authenticate(user=self.agent_user)
                barrier.wait(timeout=5)
                res = client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
                results["agent"] = res.status_code
            except Exception as e:
                results["agent_error"] = str(e)
            finally:
                connections.close_all()

        t1 = threading.Thread(target=customer_thread)
        t2 = threading.Thread(target=agent_thread)

        t1.start()
        t2.start()

        t1.join(timeout=10)
        t2.join(timeout=10)

        # Neither thread should raise uncaught Python exception
        self.assertNotIn("customer_error", results)
        self.assertNotIn("agent_error", results)

        cust_status = results.get("customer")
        agent_status = results.get("agent")

        # Crucial check: NEITHER thread got HTTP 500 (deadlock)!
        self.assertNotEqual(cust_status, 500, "Customer cancel returned HTTP 500!")
        self.assertNotEqual(agent_status, 500, "Agent start returned HTTP 500!")

        # Both actions completed cleanly with expected HTTP responses
        self.assertIn(cust_status, [200, 400, 409])
        self.assertIn(agent_status, [200, 400, 409])

        order.refresh_from_db()
        task.refresh_from_db()

        if cust_status == 200:
            # Customer cancel won the race: order and task cancelled, agent start rejected
            self.assertEqual(order.order_status, "cancelled")
            self.assertEqual(task.status, "cancelled")
            self.assertEqual(agent_status, 400)
        elif agent_status == 200:
            # Agent start won the race: order pickup_scheduled, task in_progress, customer cancel rejected
            self.assertEqual(order.order_status, "pickup_scheduled")
            self.assertEqual(task.status, "in_progress")
            self.assertEqual(cust_status, 400)

    def test_concurrent_complete_delivery_requests_with_otp_are_serialized(self):
        order = Order.objects.create(
            customer=self.customer,
            shop=self.shop,
            pickup_address_line="200 Concurrency Road",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            total_amount=Decimal("150.00"),
            order_status="ready",
        )
        task = DeliveryTask.objects.filter(order=order, task_type="delivery").first()
        task.delivery_agent = self.agent
        task.status = "in_progress"
        task.save(update_fields=["delivery_agent", "status"])

        raw_otp = "889900"
        DeliveryVerificationOTP.objects.create(
            task=task,
            code_hash=make_password(raw_otp),
            expires_at=timezone.now() + timedelta(minutes=15),
        )

        results = {}
        barrier = threading.Barrier(2)

        def worker_thread(worker_id):
            try:
                client = APIClient()
                client.force_authenticate(user=self.agent_user)
                barrier.wait(timeout=5)
                res = client.post(
                    f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                    {"otp": raw_otp},
                    format="json",
                )
                results[worker_id] = res.status_code
                results[f"{worker_id}_data"] = getattr(res, "data", None)
            except Exception as e:
                results[f"{worker_id}_error"] = str(e)
            finally:
                connections.close_all()


        t1 = threading.Thread(target=worker_thread, args=("worker_1",))
        t2 = threading.Thread(target=worker_thread, args=("worker_2",))

        t1.start()
        t2.start()

        t1.join(timeout=10)
        t2.join(timeout=10)

        self.assertNotIn("worker_1_error", results)
        self.assertNotIn("worker_2_error", results)

        s1 = results.get("worker_1")
        s2 = results.get("worker_2")

        self.assertNotEqual(s1, 500)
        self.assertNotEqual(s2, 500)

        statuses = sorted([s1, s2])
        self.assertEqual(statuses[0], 200, f"Results were: {results}")
        self.assertIn(statuses[1], [400, 409])


        task.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(task.status, "completed")
        self.assertEqual(order.order_status, "delivered")



class DeliveryAgentOTPAndFailureWorkflowTests(APITestCase):
    """
    Exhaustive tests covering Architecture Decision 26A:
    - Delivery-only OTP verification lifecycle (15-min validity, 60s resend cooldown,
      repeated incorrect attempts cooldown, rate limiting, audit logging).
    - Pickup completion without OTP.
    - Failure reporting for pickup and delivery tasks.
    - Concurrency and authorization security checks.
    """

    def setUp(self):
        self.password = "StrongPassword123!"

        self.shop_admin = User.objects.create_user(
            username="otp_test_admin",
            email="otp_admin@example.com",
            password=self.password,
            role="shop_admin",
        )
        self.shop = Shop.objects.create(
            shop_admin=self.shop_admin,
            shop_name="OTP Testing Cleaners",
            contact_number="9876543210",
            address_line="100 OTP Road",
            city="Kochi",
            district="Ernakulam",
            state="Kerala",
            pincode="682001",
            opening_time=time(9),
            closing_time=time(18),
            is_approved=True,
        )
        self.customer = User.objects.create_user(
            username="otp_customer",
            email="customer_otp@example.com",
            first_name="Alice",
            last_name="Customer",
            password=self.password,
            role="customer",
        )
        self.agent_user = User.objects.create_user(
            username="otp_agent",
            email="agent_otp@example.com",
            password=self.password,
            phone_number="+919876543232",
            role="delivery_agent",
        )
        self.agent = DeliveryAgent.objects.create(
            user=self.agent_user,
            shop=self.shop,
            shift_starts_at=time(8),
            shift_ends_at=time(20),
            is_active=True,
            is_online=True,
        )

        self.other_agent_user = User.objects.create_user(
            username="otp_other_agent",
            email="other_agent_otp@example.com",
            password=self.password,
            phone_number="+919876543233",
            role="delivery_agent",
        )
        self.other_agent = DeliveryAgent.objects.create(
            user=self.other_agent_user,
            shop=self.shop,
            shift_starts_at=time(8),
            shift_ends_at=time(20),
            is_active=True,
            is_online=True,
        )

        mail.outbox.clear()

    def create_order(self, order_status="ready"):
        return Order.objects.create(
            customer=self.customer,
            shop=self.shop,
            pickup_address_line="Flat 4B, Greenwood",
            pickup_city="Kochi",
            pickup_district="Ernakulam",
            pickup_state="Kerala",
            pickup_pincode="682001",
            total_amount=Decimal("250.00"),
            order_status=order_status,
        )

    def create_task(self, order, task_type="delivery", status="in_progress", agent=None):
        task = DeliveryTask.objects.filter(order=order, task_type=task_type).first()
        agent_to_assign = agent or self.agent
        if not task:
            return DeliveryTask.objects.create(
                order=order,
                delivery_agent=agent_to_assign,
                task_type=task_type,
                status=status,
            )
        task.status = status
        task.delivery_agent = agent_to_assign
        task.save()
        return task


    def test_successful_delivery_flow_with_valid_otp(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)

        # 1. Request OTP
        res_req = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_req.status_code, 200, res_req.data)
        self.assertIn("expires_at", res_req.data)
        self.assertEqual(res_req.data["resend_cooldown_seconds"], 60)
        self.assertNotIn("otp", res_req.data)

        # Verify email was dispatched
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["customer_otp@example.com"])
        otp_match = re.search(r"\b\d{6}\b", mail.outbox[0].body)
        self.assertIsNotNone(otp_match)
        otp = otp_match.group()

        # 2. Verify Audit log recorded generation
        audit_log = DeliveryOTPAuditLog.objects.filter(task=task).first()
        self.assertIsNotNone(audit_log)
        self.assertEqual(audit_log.action, DeliveryOTPAuditLog.ACTION_GENERATED)
        self.assertEqual(audit_log.delivery_agent, self.agent)

        # 3. Complete task with valid OTP
        res_comp = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": otp},
            format="json",
        )
        self.assertEqual(res_comp.status_code, 200, res_comp.data)
        self.assertEqual(res_comp.data["status"], "completed")

        task.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(task.status, "completed")
        self.assertIsNotNone(task.completed_at)
        self.assertEqual(order.order_status, "delivered")

        # 4. Verify OTP record marked verified
        otp_record = DeliveryVerificationOTP.objects.filter(task=task).first()
        self.assertIsNotNone(otp_record.verified_at)

        # 5. Verify audit log recorded verification
        latest_audit = DeliveryOTPAuditLog.objects.filter(task=task).first()
        self.assertEqual(latest_audit.action, DeliveryOTPAuditLog.ACTION_VERIFIED)

    def test_delivery_completion_missing_otp_rejected_400(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/", {})
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("otp", res.data)

        task.refresh_from_db()
        self.assertEqual(task.status, "in_progress")

    def test_delivery_completion_without_any_otp_issued_rejected_400(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "123456"},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("otp", res.data)
        self.assertIn("No active OTP found", str(res.data["otp"]))

    def test_delivery_completion_incorrect_otp_rejected_400(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "000000"},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("otp", res.data)
        self.assertIn("Invalid OTP", str(res.data["otp"]))

        otp_record = DeliveryVerificationOTP.objects.get(task=task)
        self.assertEqual(otp_record.consecutive_failed_attempts, 1)

        failed_audit = DeliveryOTPAuditLog.objects.filter(
            task=task,
            action=DeliveryOTPAuditLog.ACTION_FAILED_ATTEMPT,
        ).first()
        self.assertIsNotNone(failed_audit)

    def test_delivery_completion_expired_otp_rejected_400(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        past_time = timezone.now() - timedelta(minutes=16)
        DeliveryVerificationOTP.objects.create(
            task=task,
            code_hash=make_password("654321"),
            expires_at=past_time,
        )

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "654321"},
            format="json",
        )
        self.assertEqual(res.status_code, 400, res.data)
        self.assertIn("otp", res.data)
        self.assertIn("expired", str(res.data["otp"]).lower())

    def test_resend_cooldown_60_seconds_enforced_429(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)

        res_1 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_1.status_code, 200)

        res_2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_2.status_code, 429, res_2.data)
        self.assertIn("Please wait", res_2.data["detail"])

    def test_resend_after_cooldown_invalidates_previous_otp(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        otp_1 = re.search(r"\b\d{6}\b", mail.outbox[-1].body).group()

        initial_otp = DeliveryVerificationOTP.objects.get(task=task)
        initial_otp.created_at = timezone.now() - timedelta(seconds=65)
        initial_otp.save(update_fields=["created_at"])

        res_2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_2.status_code, 200)
        otp_2 = re.search(r"\b\d{6}\b", mail.outbox[-1].body).group()

        initial_otp.refresh_from_db()
        self.assertIsNotNone(initial_otp.invalidated_at)

        res_old = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": otp_1},
            format="json",
        )
        self.assertEqual(res_old.status_code, 400)

        res_new = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": otp_2},
            format="json",
        )
        self.assertEqual(res_new.status_code, 200)
        self.assertEqual(res_new.data["status"], "completed")

    def test_repeated_incorrect_attempts_cooldown_and_recovery(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        valid_otp = re.search(r"\b\d{6}\b", mail.outbox[-1].body).group()

        # Attempts 1 through 4: rejected with 400 (under threshold of 5)
        for i in range(1, 5):
            res = self.client.post(
                f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                {"otp": f"00000{i}"},
                format="json",
            )
            self.assertEqual(res.status_code, 400)
            self.assertIn("Invalid OTP", str(res.data))

        # Attempt 5: triggers 60s cooldown (429)
        res5 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "000005"},
            format="json",
        )
        self.assertEqual(res5.status_code, 429)
        self.assertIn("Cooldown activated", res5.data["detail"])

        otp_record = DeliveryVerificationOTP.objects.get(task=task)
        self.assertIsNotNone(otp_record.cooldown_until)

        # Attempt 6 during active cooldown is blocked with 429 even with valid OTP
        res6 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": valid_otp},
            format="json",
        )
        self.assertEqual(res6.status_code, 429)

        # Simulate expiration of cooldown
        otp_record.cooldown_until = timezone.now() - timedelta(seconds=1)
        otp_record.save(update_fields=["cooldown_until"])

        # Attempt 7 after cooldown recovery succeeds with valid OTP
        res7 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": valid_otp},
            format="json",
        )
        self.assertEqual(res7.status_code, 200, res7.data)
        self.assertEqual(res7.data["status"], "completed")

    def test_threshold_of_5_consecutive_failures_exact(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        otp_record = DeliveryVerificationOTP.objects.get(task=task)

        # Attempts 1 through 4: consecutive count increases, cooldown_until is None, HTTP 400
        for attempt_num in range(1, 5):
            res = self.client.post(
                f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                {"otp": f"11111{attempt_num}"},
                format="json",
            )
            self.assertEqual(res.status_code, 400)
            otp_record.refresh_from_db()
            self.assertEqual(otp_record.consecutive_failed_attempts, attempt_num)
            self.assertIsNone(otp_record.cooldown_until)

        # Attempt 5: exactly triggers cooldown, HTTP 429
        res5 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "111115"},
            format="json",
        )
        self.assertEqual(res5.status_code, 429)
        otp_record.refresh_from_db()
        self.assertEqual(otp_record.consecutive_failed_attempts, 5)
        self.assertIsNotNone(otp_record.cooldown_until)

        # Attempt 6: still in cooldown, HTTP 429
        res6 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "111116"},
            format="json",
        )
        self.assertEqual(res6.status_code, 429)

    def test_successful_verification_resets_failed_attempts_counter(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        valid_otp = re.search(r"\b\d{6}\b", mail.outbox[-1].body).group()

        # 4 incorrect attempts (one below threshold of 5)
        for i in range(1, 5):
            res = self.client.post(
                f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                {"otp": f"00000{i}"},
                format="json",
            )
            self.assertEqual(res.status_code, 400)

        otp_record = DeliveryVerificationOTP.objects.get(task=task)
        self.assertEqual(otp_record.consecutive_failed_attempts, 4)
        self.assertIsNone(otp_record.cooldown_until)

        # 5th attempt is valid OTP: completes successfully and resets counter
        res_valid = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": valid_otp},
            format="json",
        )
        self.assertEqual(res_valid.status_code, 200)

        otp_record.refresh_from_db()
        self.assertIsNotNone(otp_record.verified_at)
        self.assertEqual(otp_record.consecutive_failed_attempts, 0)
        self.assertIsNone(otp_record.cooldown_until)

    @override_settings(DELIVERY_OTP_INCORRECT_ATTEMPTS_THRESHOLD=2)
    def test_configurable_threshold_via_settings(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        # Attempt 1: 400
        res1 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "000001"},
            format="json",
        )
        self.assertEqual(res1.status_code, 400)

        # Attempt 2: 429 (triggers cooldown at overridden threshold 2)
        res2 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "000002"},
            format="json",
        )
        self.assertEqual(res2.status_code, 429)
        self.assertIn("Cooldown activated", res2.data["detail"])

    def test_replaying_consumed_otp_rejected(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        otp = re.search(r"\b\d{6}\b", mail.outbox[-1].body).group()

        res1 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/", {"otp": otp}, format="json")
        self.assertEqual(res1.status_code, 200)

        # Replay attempt fails because task is already completed
        res2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/", {"otp": otp}, format="json")
        self.assertEqual(res2.status_code, 400)
        self.assertIn("status", res2.data)

    def test_pickup_completion_without_otp_succeeds_and_rejects_otp_payload(self):
        order = self.create_order(order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)

        res_with_otp = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "123456"},
            format="json",
        )
        self.assertEqual(res_with_otp.status_code, 400)
        self.assertIn("otp", res_with_otp.data)

        res_pickup = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/complete/")
        self.assertEqual(res_pickup.status_code, 200, res_pickup.data)
        self.assertEqual(res_pickup.data["status"], "completed")

        order.refresh_from_db()
        self.assertEqual(order.order_status, "picked_up")

    def test_request_otp_on_pickup_task_rejected_400(self):
        order = self.create_order(order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res.status_code, 400)
        self.assertIn("task_type", res.data)

    def test_unauthorized_agent_cannot_access_or_complete_other_agent_task_404(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress", agent=self.agent)

        self.client.force_authenticate(user=self.other_agent_user)
        res_req = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_req.status_code, 404)

        res_comp = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "123456"},
            format="json",
        )
        self.assertEqual(res_comp.status_code, 404)

        res_fail = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/fail/",
            {"reason": "Attempting fail"},
            format="json",
        )
        self.assertEqual(res_fail.status_code, 404)

    def test_fail_action_on_pickup_task(self):
        order = self.create_order(order_status="pickup_scheduled")
        task = self.create_task(order, task_type="pickup", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        reason_text = "Customer address not found and customer phone unreachable."
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/fail/",
            {"reason": reason_text},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "failed")
        self.assertEqual(res.data["failure_reason"], reason_text)

        task.refresh_from_db()
        self.assertEqual(task.status, "failed")
        self.assertEqual(task.failure_reason, reason_text)
        self.assertIsNone(task.completed_at)

        order.refresh_from_db()
        self.assertEqual(order.order_status, "pickup_scheduled")

    def test_fail_action_on_delivery_task_invalidates_otp(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        reason_text = "Customer refused delivery due to torn packaging."
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/fail/",
            {"reason": reason_text},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "failed")

        task.refresh_from_db()
        self.assertEqual(task.status, "failed")
        self.assertEqual(task.failure_reason, reason_text)

        otp_record = DeliveryVerificationOTP.objects.get(task=task)
        self.assertIsNotNone(otp_record.invalidated_at)

        order.refresh_from_db()
        self.assertEqual(order.order_status, "ready")

    def test_fail_action_requires_non_empty_reason(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/fail/",
            {"reason": "   "},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("reason", res.data)

    def test_fail_action_rejected_on_terminal_task(self):
        order = self.create_order(order_status="delivered")
        task = self.create_task(order, task_type="delivery", status="completed")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/fail/",
            {"reason": "Too late"},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("status", res.data)

    def test_request_otp_blocked_while_attempt_cooldown_is_active_429(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        # Fail 5 attempts to trigger attempt cooldown
        for i in range(5):
            self.client.post(
                f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                {"otp": f"00000{i}"},
                format="json",
            )

        active_otp = DeliveryVerificationOTP.objects.get(task=task)
        self.assertIsNotNone(active_otp.cooldown_until)

        # Advance created_at past 60s so resend cooldown would normally be clear,
        # but keep cooldown_until active in the future
        active_otp.created_at = timezone.now() - timedelta(seconds=70)
        active_otp.cooldown_until = timezone.now() + timedelta(seconds=45)
        active_otp.save(update_fields=["created_at", "cooldown_until"])

        # Request OTP should be blocked because attempt cooldown is active
        res_blocked = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_blocked.status_code, 429)
        self.assertIn("wait", res_blocked.data["detail"].lower())

    def test_recovery_after_cooldown_provides_fresh_attempt_cycle(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        # Fail 5 attempts to trigger cooldown
        for i in range(5):
            self.client.post(
                f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                {"otp": f"00000{i}"},
                format="json",
            )

        otp_record = DeliveryVerificationOTP.objects.get(task=task)
        self.assertIsNotNone(otp_record.cooldown_until)

        # Advance time past cooldown
        otp_record.cooldown_until = timezone.now() - timedelta(seconds=1)
        otp_record.save(update_fields=["cooldown_until"])

        # Attempts 1 through 4 of new cycle return 400 (fresh cycle granted)
        for attempt in range(1, 5):
            res_after = self.client.post(
                f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
                {"otp": f"99999{attempt}"},
                format="json",
            )
            self.assertEqual(res_after.status_code, 400)
            self.assertIn("Invalid OTP", str(res_after.data["otp"]))
            otp_record.refresh_from_db()
            self.assertEqual(otp_record.consecutive_failed_attempts, attempt)
            self.assertIsNone(otp_record.cooldown_until)

        # Attempt 5 of new cycle triggers cooldown again (429)
        res_5th = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": "999995"},
            format="json",
        )
        self.assertEqual(res_5th.status_code, 429)
        otp_record.refresh_from_db()
        self.assertEqual(otp_record.consecutive_failed_attempts, 5)
        self.assertIsNotNone(otp_record.cooldown_until)

    def test_end_to_end_fail_and_reassign_workflow(self):
        # 1. Order is ready and assigned to agent 1
        order = self.create_order(order_status="ready")
        task = self.create_task(
            order,
            task_type="delivery",
            status="assigned",
            agent=self.agent,
        )

        # 2. Agent 1 starts task
        self.client.force_authenticate(user=self.agent_user)
        res_start = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res_start.status_code, 200)

        # 3. Agent 1 requests OTP, then reports failure
        self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        fail_reason = "Customer premises locked and customer unreachable after multiple calls."
        res_fail = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/fail/",
            {"reason": fail_reason},
            format="json",
        )
        self.assertEqual(res_fail.status_code, 200)
        task.refresh_from_db()
        self.assertEqual(task.status, "failed")
        self.assertEqual(task.failure_reason, fail_reason)

        # Confirm order remains ready
        order.refresh_from_db()
        self.assertEqual(order.order_status, "ready")

        # 4. Shop Admin reassigns the failed task to other_agent
        self.client.force_authenticate(user=self.shop_admin)
        res_reassign = self.client.post(
            f"/api/shop-admin/delivery-tasks/{task.id}/assign/",
            {"delivery_agent_id": self.other_agent.id},
            format="json",
        )
        self.assertEqual(res_reassign.status_code, 200, res_reassign.data)
        self.assertEqual(res_reassign.data["status"], "assigned")
        self.assertEqual(res_reassign.data["delivery_agent"]["id"], self.other_agent.id)
        self.assertEqual(res_reassign.data["failure_reason"], "")

        task.refresh_from_db()
        self.assertEqual(task.status, "assigned")
        self.assertEqual(task.delivery_agent, self.other_agent)
        self.assertEqual(task.failure_reason, "")

        # 5. Agent 2 starts task, requests new OTP, and completes delivery
        self.client.force_authenticate(user=self.other_agent_user)
        res_start_2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/start/")
        self.assertEqual(res_start_2.status_code, 200)

        res_otp_2 = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_otp_2.status_code, 200)
        new_otp = re.search(r"\b\d{6}\b", mail.outbox[-1].body).group()

        res_complete_2 = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": new_otp},
            format="json",
        )
        self.assertEqual(res_complete_2.status_code, 200, res_complete_2.data)
        self.assertEqual(res_complete_2.data["status"], "completed")

        # 6. Final invariant checks: order delivered, single task, no conflicting tasks
        order.refresh_from_db()
        self.assertEqual(order.order_status, "delivered")
        self.assertEqual(DeliveryTask.objects.filter(order=order).count(), 1)

    def test_request_otp_email_exception_returns_503_and_rolls_back_otp(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        with patch("logistics.views.delivery_agent.send_mail", side_effect=RuntimeError("Resend API error")), \
             self.assertLogs("logistics.delivery_agent", level="ERROR") as log_ctx:
            res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        self.assertEqual(res.status_code, 503)
        self.assertIn("Unable to deliver verification code", res.data["detail"])
        self.assertFalse(DeliveryVerificationOTP.objects.filter(task=task).exists())
        self.assertFalse(DeliveryOTPAuditLog.objects.filter(task=task).exists())
        joined_logs = "\n".join(log_ctx.output)
        self.assertIn(f"task {task.pk}", joined_logs)

        # Agent can retry immediately without being trapped in a 60s cooldown
        res_retry = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_retry.status_code, 200, res_retry.data)
        self.assertTrue(DeliveryVerificationOTP.objects.filter(task=task, invalidated_at__isnull=True).exists())

    def test_request_otp_zero_sent_count_returns_503_and_preserves_prior_otp(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        res_first = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res_first.status_code, 200)
        first_otp = DeliveryVerificationOTP.objects.get(task=task)
        first_otp.created_at = timezone.now() - timedelta(seconds=65)
        first_otp.save(update_fields=["created_at"])

        with patch("logistics.views.delivery_agent.send_mail", return_value=0):
            res_fail = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        self.assertEqual(res_fail.status_code, 503)
        first_otp.refresh_from_db()
        self.assertIsNone(first_otp.invalidated_at)
        self.assertEqual(DeliveryVerificationOTP.objects.filter(task=task).count(), 1)

    def test_request_otp_without_customer_email_returns_400(self):
        self.customer.email = ""
        self.customer.save(update_fields=["email"])
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(DeliveryVerificationOTP.objects.filter(task=task).exists())
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(
        EMAIL_TEST_MODE=True,
        EMAIL_TEST_RECIPIENT="verified-tester@example.com",
    )
    def test_request_otp_respects_temporary_email_test_mode(self):
        order = self.create_order(order_status="ready")
        task = self.create_task(order, task_type="delivery", status="in_progress")

        self.client.force_authenticate(user=self.agent_user)
        with self.assertLogs("config.email", level="INFO") as log_ctx:
            res = self.client.post(f"/api/delivery-agent/delivery-tasks/{task.id}/request-otp/")

        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(len(mail.outbox), 1)
        sent_msg = mail.outbox[0]
        self.assertEqual(sent_msg.to, ["verified-tester@example.com"])
        self.assertIn("customer_otp@example.com", sent_msg.subject)
        self.assertIn("Intended recipient(s): customer_otp@example.com", sent_msg.body)

        otp_match = re.search(r"\b\d{6}\b", sent_msg.body)
        self.assertIsNotNone(otp_match)
        otp = otp_match.group()

        joined_logs = "\n".join(log_ctx.output)
        self.assertIn("purpose=delivery_verification_otp", joined_logs)
        self.assertIn("intended_recipient_count=1", joined_logs)
        self.assertNotIn("customer_otp@example.com", joined_logs)
        self.assertNotIn("verified-tester@example.com", joined_logs)
        self.assertNotIn(otp, joined_logs)

        res_comp = self.client.post(
            f"/api/delivery-agent/delivery-tasks/{task.id}/complete/",
            {"otp": otp},
            format="json",
        )
        self.assertEqual(res_comp.status_code, 200, res_comp.data)