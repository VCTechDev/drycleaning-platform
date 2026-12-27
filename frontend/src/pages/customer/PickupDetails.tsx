import { useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Check,
    FileText,
    MapPin,
    ShieldCheck,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { createOrder } from "../../services/orderService";
import type { Shop } from "../../types/shop";
import type { ShopService } from "../../types/shopService";

const KERALA_DISTRICTS = [
    "Thiruvananthapuram",
    "Kollam",
    "Pathanamthitta",
    "Alappuzha",
    "Kottayam",
    "Idukki",
    "Ernakulam",
    "Thrissur",
    "Palakkad",
    "Malappuram",
    "Kozhikode",
    "Wayanad",
    "Kannur",
    "Kasaragod",
] as const;

const PICKUP_FIELDS = [
    "pickup_address_line",
    "pickup_city",
    "pickup_district",
    "pickup_state",
    "pickup_pincode",
    "note",
] as const;

type PickupField = (typeof PICKUP_FIELDS)[number];
type PickupAddressState = Record<PickupField, string>;
type PickupFieldErrors = Partial<Record<PickupField, string>>;
type FieldElement =
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLTextAreaElement;

const PINCODE_REGEX = /^[0-9]{6}$/;
const DEFAULT_ORDER_ERROR =
    "Unable to place the order. Please check your details and try again.";

const getInputClassName = (hasError: boolean, extraClasses = "") => {
    const base = extraClasses ? `form-input ${extraClasses}` : "form-input";

    return hasError
        ? `${base} border border-red-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200`
        : base;
};

const validatePickupForm = (
    address: PickupAddressState
): PickupFieldErrors => {
    const errors: PickupFieldErrors = {};
    const addressLine = address.pickup_address_line.trim();
    const city = address.pickup_city.trim();
    const district = address.pickup_district.trim();
    const state = address.pickup_state.trim();
    const pincode = address.pickup_pincode.trim();
    const note = address.note.trim();

    if (!addressLine) {
        errors.pickup_address_line = "Please enter your pickup address.";
    } else if (addressLine.length > 244) {
        errors.pickup_address_line =
            "Pickup address must be 244 characters or fewer.";
    }

    if (!city) {
        errors.pickup_city = "Please enter your city.";
    } else if (city.length > 100) {
        errors.pickup_city = "City must be 100 characters or fewer.";
    }

    if (!district) {
        errors.pickup_district = "Please select your district.";
    } else if (
        !KERALA_DISTRICTS.includes(
            district as (typeof KERALA_DISTRICTS)[number]
        )
    ) {
        errors.pickup_district = "Please select a valid district.";
    }

    if (state !== "Kerala") {
        errors.pickup_state = "Pickup is currently available only in Kerala.";
    }

    if (!pincode) {
        errors.pickup_pincode = "Please enter your pincode.";
    } else if (!PINCODE_REGEX.test(pincode)) {
        errors.pickup_pincode = "Enter a valid 6-digit pincode.";
    }

    if (note.length > 200) {
        errors.note = "Additional note must be 200 characters or fewer.";
    }

    return errors;
};

const flattenDrfMessages = (value: unknown): string[] => {
    if (typeof value === "string" && value.trim()) {
        return [value.trim()];
    }

    if (Array.isArray(value)) {
        return value.flatMap(flattenDrfMessages);
    }

    if (value && typeof value === "object") {
        return Object.values(value as Record<string, unknown>).flatMap(
            flattenDrfMessages
        );
    }

    return [];
};

const parseOrderApiError = (
    error: unknown
): { fieldErrors: PickupFieldErrors; formError: string } => {
    if (!isAxiosError(error)) {
        return { fieldErrors: {}, formError: DEFAULT_ORDER_ERROR };
    }

    if (!error.response) {
        return {
            fieldErrors: {},
            formError:
                "Unable to reach the server. Please check your connection and try again.",
        };
    }

    const statusFallback =
        error.response.status === 401
            ? "Your session has expired. Please log in again."
            : error.response.status === 403
              ? "You do not have permission to place this order."
              : DEFAULT_ORDER_ERROR;

    const data: unknown = error.response.data;

    if (typeof data === "string") {
        const trimmed = data.trim();
        return {
            fieldErrors: {},
            formError:
                trimmed && !trimmed.startsWith("<")
                    ? trimmed
                    : statusFallback,
        };
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return { fieldErrors: {}, formError: statusFallback };
    }

    const record = data as Record<string, unknown>;
    const fieldErrors: PickupFieldErrors = {};
    const pickupFieldSet = new Set<string>(PICKUP_FIELDS);
    const otherMessages: string[] = [];

    for (const field of PICKUP_FIELDS) {
        const message = flattenDrfMessages(record[field])[0];
        if (message) {
            fieldErrors[field] = message;
        }
    }

    for (const [key, value] of Object.entries(record)) {
        if (pickupFieldSet.has(key)) {
            continue;
        }

        const message = flattenDrfMessages(value)[0];
        if (!message) {
            continue;
        }

        if (key === "items") {
            otherMessages.push(`Order items: ${message}`);
        } else {
            otherMessages.push(message);
        }
    }

    if (otherMessages.length > 0) {
        return {
            fieldErrors,
            formError: otherMessages[0],
        };
    }

    if (Object.keys(fieldErrors).length > 0) {
        return {
            fieldErrors,
            formError: "Please fix the highlighted fields and try again.",
        };
    }

    return {
        fieldErrors: {},
        formError: statusFallback,
    };
};

type PickupState = {
    shop: Shop;
    services: ShopService[];
    selectedServices: Record<number, number>;
    totalItems: number;
    totalAmount: number;
};

function PickupDetails() {
    const location = useLocation();
    const navigate = useNavigate();

    const state = location.state as PickupState | null;

    const [address, setAddress] = useState<PickupAddressState>({
        pickup_address_line: "",
        pickup_city: "",
        pickup_district: "",
        pickup_state: "Kerala",
        pickup_pincode: "",
        note: "",
    });

    const [fieldErrors, setFieldErrors] = useState<PickupFieldErrors>({});
    const [formError, setFormError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const fieldRefs = useRef<Partial<Record<PickupField, FieldElement | null>>>(
        {}
    );
    const formErrorRef = useRef<HTMLDivElement | null>(null);

    const selectedServices = state?.services || [];
    const selectedQuantities = state?.selectedServices || {};

    const totalAmount = useMemo(() => {
        return selectedServices.reduce((total, service) => {
            const quantity =
                selectedQuantities[service.id] || 0;

            return (
                total +
                Number(service.price) * quantity
            );
        }, 0);
    }, [selectedServices, selectedQuantities]);

    const totalItems = useMemo(() => {
        return Object.values(selectedQuantities).reduce(
            (total, quantity) => total + quantity,
            0
        );
    }, [selectedQuantities]);

    if (!state?.shop) {
        return (
            <div className="min-h-screen bg-[#F5FAFF] px-4 py-10">
                <div className="mx-auto max-w-5xl">
                    <p className="text-[#596989]">
                        Order information is no longer available.
                    </p>

                    <Button
                        className="mt-4"
                        onClick={() =>
                            navigate("/customer/shops")
                        }
                    >
                        Back to Shops
                    </Button>
                </div>
            </div>
        );
    }

    const updateAddressField = (field: PickupField, value: string) => {
        setAddress((current) => ({
            ...current,
            [field]: value,
        }));

        setFieldErrors((current) => {
            if (!current[field]) {
                return current;
            }

            const next = { ...current };
            delete next[field];
            return next;
        });

        if (formError) {
            setFormError("");
        }
    };

    const focusFirstInvalidField = (errors: PickupFieldErrors) => {
        const firstField = PICKUP_FIELDS.find((field) =>
            Boolean(errors[field])
        );
        if (!firstField) {
            return;
        }

        const element = fieldRefs.current[firstField];
        if (!element) {
            return;
        }

        element.scrollIntoView({ behavior: "smooth", block: "center" });
        element.focus({ preventScroll: true });
    };

    const scrollToFormError = () => {
        requestAnimationFrame(() => {
            formErrorRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });
        });
    };

    const handleCreateOrder = async (event?: FormEvent<HTMLFormElement>) => {
        event?.preventDefault();

        if (submittingRef.current || submitting || !state.shop.id) return;

        const validationErrors = validatePickupForm(address);
        if (Object.keys(validationErrors).length > 0) {
            setFieldErrors(validationErrors);
            setFormError("Please fix the highlighted fields and try again.");
            focusFirstInvalidField(validationErrors);
            return;
        }

        const items = selectedServices.map((service) => ({
            shop_service: service.id,
            quantity: selectedQuantities[service.id] ?? 1,
        }));

        if (
            items.length === 0 ||
            items.some(
                (item) =>
                    !item.shop_service ||
                    !Number.isInteger(item.quantity) ||
                    item.quantity < 1
            )
        ) {
            setFieldErrors({});
            setFormError(
                "Please select at least one valid service before placing your order."
            );
            scrollToFormError();
            return;
        }

        setFieldErrors({});
        setFormError("");
        submittingRef.current = true;
        setSubmitting(true);

        try {
            const orderData = {
                shop: state.shop.id,
                pickup_address_line: address.pickup_address_line.trim(),
                pickup_city: address.pickup_city.trim(),
                pickup_district: address.pickup_district.trim(),
                pickup_state: address.pickup_state.trim(),
                pickup_pincode: address.pickup_pincode.trim(),
                note: address.note.trim(),
                items,
            };

            const order = await createOrder(orderData);

            if (order.id == null) {
                navigate("/customer/orders", { replace: true });
                return;
            }

            navigate(`/customer/orders/${order.id}`, {
                replace: true,
            });
        } catch (error) {
            console.error(
                "ORDER CREATION FAILED:",
                error
            );

            const parsedError = parseOrderApiError(error);
            setFieldErrors(parsedError.fieldErrors);
            setFormError(parsedError.formError);

            submittingRef.current = false;
            setSubmitting(false);

            if (Object.keys(parsedError.fieldErrors).length > 0) {
                focusFirstInvalidField(parsedError.fieldErrors);
            } else {
                scrollToFormError();
            }
        }
    };

    return (
        <div className="min-h-screen bg-[#F5FAFF] pb-10">
            <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">

                {/* Back */}
                <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="inline-flex items-center gap-2 text-sm font-medium text-[#087CC1]"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to services
                </button>

                {/* Progress */}
                <div className="mx-auto mt-7 flex max-w-xl items-start">
                    <ProgressStep
                        number="✓"
                        label="Shop"
                        completed
                    />

                    <ProgressLine />

                    <ProgressStep
                        number="✓"
                        label="Services"
                        completed
                    />

                    <ProgressLine />

                    <ProgressStep
                        number="3"
                        label="Pickup"
                        active
                    />
                </div>

                {/* Header */}
                <section className="mt-8">
                    <p className="text-xs font-bold tracking-[0.18em] text-[#087CC1]">
                        PICKUP DETAILS
                    </p>

                    <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-[#10194A] sm:text-4xl">
                        Where should we pick up?
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#596989] sm:text-base">
                        Enter your pickup address so we can
                        collect your clothes from your
                        doorstep.
                    </p>
                </section>

                {/* Main */}
                <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">

                    {/* Form */}
                    <Card className="rounded-[20px] border-[#E3E8F2] bg-white p-5 shadow-sm sm:p-7">
                        <div className="flex items-center gap-3">
                            <MapPin className="h-6 w-6 text-[#087CC1]" />

                            <h2 className="font-heading text-xl font-bold text-[#10194A]">
                                Pickup address
                            </h2>
                        </div>

                        <form onSubmit={handleCreateOrder} noValidate>
                            <div className="mt-6 space-y-5">

                                <FormField
                                    label="Pickup address"
                                    htmlFor="pickup_address_line"
                                    error={fieldErrors.pickup_address_line}
                                >
                                    <input
                                        id="pickup_address_line"
                                        name="pickup_address_line"
                                        ref={(element) => {
                                            fieldRefs.current.pickup_address_line =
                                                element;
                                        }}
                                        value={
                                            address.pickup_address_line
                                        }
                                        onChange={(e) =>
                                            updateAddressField(
                                                "pickup_address_line",
                                                e.target.value
                                            )
                                        }
                                        placeholder="House name, street, locality"
                                        aria-invalid={Boolean(
                                            fieldErrors.pickup_address_line
                                        )}
                                        aria-describedby={
                                            fieldErrors.pickup_address_line
                                                ? "pickup_address_line-error"
                                                : undefined
                                        }
                                        className={getInputClassName(
                                            Boolean(
                                                fieldErrors.pickup_address_line
                                            )
                                        )}
                                    />
                                </FormField>

                                <div className="grid gap-5 sm:grid-cols-2">
                                    <FormField
                                        label="City"
                                        htmlFor="pickup_city"
                                        error={fieldErrors.pickup_city}
                                    >
                                        <input
                                            id="pickup_city"
                                            name="pickup_city"
                                            ref={(element) => {
                                                fieldRefs.current.pickup_city =
                                                    element;
                                            }}
                                            value={
                                                address.pickup_city
                                            }
                                            onChange={(e) =>
                                                updateAddressField(
                                                    "pickup_city",
                                                    e.target.value
                                                )
                                            }
                                            placeholder="Enter city"
                                            aria-invalid={Boolean(
                                                fieldErrors.pickup_city
                                            )}
                                            aria-describedby={
                                                fieldErrors.pickup_city
                                                    ? "pickup_city-error"
                                                    : undefined
                                            }
                                            className={getInputClassName(
                                                Boolean(
                                                    fieldErrors.pickup_city
                                                )
                                            )}
                                        />
                                    </FormField>

                                    <FormField
                                        label="District"
                                        htmlFor="pickup_district"
                                        error={fieldErrors.pickup_district}
                                    >
                                        <select
                                            id="pickup_district"
                                            name="pickup_district"
                                            ref={(element) => {
                                                fieldRefs.current.pickup_district =
                                                    element;
                                            }}
                                            value={
                                                address.pickup_district
                                            }
                                            onChange={(e) =>
                                                updateAddressField(
                                                    "pickup_district",
                                                    e.target.value
                                                )
                                            }
                                            aria-invalid={Boolean(
                                                fieldErrors.pickup_district
                                            )}
                                            aria-describedby={
                                                fieldErrors.pickup_district
                                                    ? "pickup_district-error"
                                                    : undefined
                                            }
                                            className={getInputClassName(
                                                Boolean(
                                                    fieldErrors.pickup_district
                                                )
                                            )}
                                        >
                                            <option value="">
                                                Select district
                                            </option>
                                            {KERALA_DISTRICTS.map(
                                                (district) => (
                                                    <option
                                                        key={district}
                                                        value={district}
                                                    >
                                                        {district}
                                                    </option>
                                                )
                                            )}
                                        </select>
                                    </FormField>
                                </div>

                                <div className="grid gap-5 sm:grid-cols-2">
                                    <FormField
                                        label="State"
                                        htmlFor="pickup_state"
                                        error={fieldErrors.pickup_state}
                                    >
                                        <input
                                            id="pickup_state"
                                            name="pickup_state"
                                            ref={(element) => {
                                                fieldRefs.current.pickup_state =
                                                    element;
                                            }}
                                            value={
                                                address.pickup_state
                                            }
                                            readOnly
                                            aria-invalid={Boolean(
                                                fieldErrors.pickup_state
                                            )}
                                            aria-describedby={
                                                fieldErrors.pickup_state
                                                    ? "pickup_state-error"
                                                    : undefined
                                            }
                                            className={getInputClassName(
                                                Boolean(
                                                    fieldErrors.pickup_state
                                                ),
                                                "bg-[#F8FBFF]"
                                            )}
                                        />
                                    </FormField>

                                    <FormField
                                        label="Pincode"
                                        htmlFor="pickup_pincode"
                                        error={fieldErrors.pickup_pincode}
                                    >
                                        <input
                                            id="pickup_pincode"
                                            name="pickup_pincode"
                                            ref={(element) => {
                                                fieldRefs.current.pickup_pincode =
                                                    element;
                                            }}
                                            value={
                                                address.pickup_pincode
                                            }
                                            onChange={(e) =>
                                                updateAddressField(
                                                    "pickup_pincode",
                                                    e.target.value
                                                )
                                            }
                                            placeholder="Enter pincode"
                                            inputMode="numeric"
                                            maxLength={6}
                                            aria-invalid={Boolean(
                                                fieldErrors.pickup_pincode
                                            )}
                                            aria-describedby={
                                                fieldErrors.pickup_pincode
                                                    ? "pickup_pincode-error"
                                                    : undefined
                                            }
                                            className={getInputClassName(
                                                Boolean(
                                                    fieldErrors.pickup_pincode
                                                )
                                            )}
                                        />
                                    </FormField>
                                </div>

                                <FormField
                                    label={
                                        <span className="flex items-center gap-2">
                                            Additional note
                                            <span className="rounded-full bg-[#EAF4FF] px-2 py-0.5 text-xs font-normal text-[#496C9E]">
                                                Optional
                                            </span>
                                        </span>
                                    }
                                    htmlFor="note"
                                    error={fieldErrors.note}
                                >
                                    <textarea
                                        id="note"
                                        name="note"
                                        ref={(element) => {
                                            fieldRefs.current.note = element;
                                        }}
                                        value={address.note}
                                        onChange={(e) =>
                                            updateAddressField(
                                                "note",
                                                e.target.value
                                            )
                                        }
                                        maxLength={200}
                                        rows={4}
                                        placeholder="Any special instructions for pickup? (Optional)"
                                        aria-invalid={Boolean(fieldErrors.note)}
                                        aria-describedby={
                                            fieldErrors.note
                                                ? "note-error"
                                                : undefined
                                        }
                                        className={getInputClassName(
                                            Boolean(fieldErrors.note),
                                            "resize-none py-3"
                                        )}
                                    />

                                    <div className="mt-1 text-right text-xs text-[#7182A3]">
                                        {address.note.length}/200
                                    </div>
                                </FormField>
                            </div>

                            {formError && (
                                <div
                                    ref={formErrorRef}
                                    role="alert"
                                    className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                                >
                                    <AlertCircle
                                        className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                                        aria-hidden="true"
                                    />
                                    <span>{formError}</span>
                                </div>
                            )}

                            <Button
                                type="submit"
                                disabled={submitting}
                                className="mt-5 h-12 w-full rounded-xl bg-[#087CC1] text-base font-semibold hover:bg-[#076FAE]"
                            >
                                {submitting
                                    ? "Placing order..."
                                    : "Place Order"}

                                {!submitting && (
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                )}
                            </Button>
                        </form>

                        <p className="mt-3 text-center text-xs text-[#7182A3]">
                            By placing this order, you
                            confirm that the pickup details
                            are correct.
                        </p>
                    </Card>

                    {/* Summary */}
                    <Card className="h-fit rounded-[20px] border-[#E3E8F2] bg-white p-5 shadow-sm sm:p-6">
                        <div className="flex items-center gap-3">
                            <FileText className="h-5 w-5 text-[#087CC1]" />

                            <h2 className="font-heading text-xl font-bold text-[#10194A]">
                                Order summary
                            </h2>
                        </div>

                        {/* Shop */}
                        <div className="mt-5 flex gap-3">
                            <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#EEF3F9]">
                                {state.shop.image ? (
                                    <img
                                        src={state.shop.image}
                                        alt={state.shop.shop_name}
                                        className="h-full w-full object-cover"
                                    />
                                ) : null}
                            </div>

                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="font-heading font-bold text-[#10194A]">
                                        {state.shop.shop_name}
                                    </h3>

                                    <span className="rounded-full bg-[#DDF8E7] px-2.5 py-1 text-xs font-semibold text-[#119447]">
                                        {state.shop.is_open
                                            ? "Open"
                                            : "Closed"}
                                    </span>
                                </div>

                                <div className="mt-2 flex items-center gap-2 text-sm text-[#596989]">
                                    <MapPin className="h-4 w-4 shrink-0" />
                                    {state.shop.city},{" "}
                                    {state.shop.district}
                                </div>
                            </div>
                        </div>

                        <div className="my-5 border-t border-[#E3E8F2]" />

                        <h3 className="font-semibold text-[#10194A]">
                            Selected services
                        </h3>

                        <div className="mt-3 space-y-3">
                            {selectedServices.map(
                                (service) => {
                                    const quantity =
                                        selectedQuantities[
                                            service.id
                                        ] || 0;

                                    const lineTotal =
                                        Number(
                                            service.price
                                        ) * quantity;

                                    return (
                                        <div
                                            key={service.id}
                                            className="flex items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-[#10194A]">
                                                    {
                                                        service.service
                                                    }
                                                </p>

                                                <p className="mt-1 text-sm text-[#596989]">
                                                    {quantity} × ₹
                                                    {Number(
                                                        service.price
                                                    ).toFixed(0)}
                                                </p>
                                            </div>

                                            <p className="shrink-0 font-semibold text-[#10194A]">
                                                ₹
                                                {lineTotal.toFixed(
                                                    0
                                                )}
                                            </p>
                                        </div>
                                    );
                                }
                            )}
                        </div>

                        <div className="my-5 border-t border-[#E3E8F2]" />

                        <div className="flex items-end justify-between">
                            <div>
                                <p className="text-sm text-[#596989]">
                                    Total ({totalItems} items)
                                </p>
                            </div>

                            <p className="text-3xl font-bold text-[#10194A]">
                                ₹{totalAmount.toFixed(0)}
                            </p>
                        </div>

                        <div className="mt-5 flex gap-3 rounded-2xl bg-[#F0F8FF] p-4">
                            <ShieldCheck className="h-6 w-6 shrink-0 text-[#087CC1]" />

                            <div>
                                <p className="text-sm font-semibold text-[#087CC1]">
                                    Pickup from your doorstep
                                </p>

                                <p className="mt-1 text-xs leading-5 text-[#496C9E]">
                                    Our pickup team will
                                    collect your clothes
                                    from the address you
                                    provide.
                                </p>
                            </div>
                        </div>
                    </Card>
                </div>
            </main>
        </div>
    );
}

function ProgressStep({
    number,
    label,
    completed = false,
    active = false,
}: {
    number: string;
    label: string;
    completed?: boolean;
    active?: boolean;
}) {
    return (
        <div className="flex min-w-0 flex-1 flex-col items-center">
            <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                    completed || active
                        ? "bg-[#087CC1] text-white"
                        : "bg-[#DCE7F2] text-[#7182A3]"
                }`}
            >
                {completed ? (
                    <Check className="h-4 w-4" />
                ) : (
                    number
                )}
            </div>

            <span
                className={`mt-2 text-xs font-medium ${
                    active
                        ? "text-[#087CC1]"
                        : "text-[#596989]"
                }`}
            >
                {label}
            </span>
        </div>
    );
}

function ProgressLine() {
    return (
        <div className="mt-4 h-0.5 flex-1 bg-[#087CC1]" />
    );
}

function FieldErrorText({ id, message }: { id?: string; message?: string }) {
    if (!message) return null;

    return (
        <p
            id={id}
            className="mt-1.5 text-xs font-medium text-red-600"
            role="alert"
        >
            {message}
        </p>
    );
}

function FormField({
    label,
    htmlFor,
    error,
    children,
}: {
    label: React.ReactNode;
    htmlFor: string;
    error?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="block">
            <label
                htmlFor={htmlFor}
                className="mb-2 block text-sm font-medium text-[#10194A]"
            >
                {label}
            </label>

            {children}

            <FieldErrorText id={`${htmlFor}-error`} message={error} />
        </div>
    );
}

export default PickupDetails;