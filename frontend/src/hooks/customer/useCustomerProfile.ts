import { useQuery } from "@tanstack/react-query";

import { useAuth } from "../useAuth";
import { getCustomerProfile } from "../../services/profileService";

export const customerProfileKeys = {
    all: ["customer", "profile"] as const,
    detail: (userId?: number) =>
        [...customerProfileKeys.all, userId ?? "current"] as const,
};

export const useCustomerProfile = () => {
    const { isAuthenticated, role, user } = useAuth();

    return useQuery({
        queryKey: customerProfileKeys.detail(user?.id),
        queryFn: getCustomerProfile,
        enabled: isAuthenticated && role === "customer",
        staleTime: 30_000,
        retry: 1,
    });
};
