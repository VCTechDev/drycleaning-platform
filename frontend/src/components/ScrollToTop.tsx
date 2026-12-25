import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

function ScrollToTop() {
    const { pathname, hash } = useLocation();
    const navigationType = useNavigationType();

    useEffect(() => {
        if (navigationType === "POP") {
            return;
        }

        if (hash) {
            const rawId = hash.slice(1);
            let elementId: string;
            try {
                elementId = decodeURIComponent(rawId);
            } catch {
                elementId = rawId;
            }

            if (elementId) {
                const target = document.getElementById(elementId);
                if (target) {
                    target.scrollIntoView({ behavior: "instant" });
                    return;
                }
            }
        }

        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }, [pathname, hash, navigationType]);

    return null;
}

export default ScrollToTop;
