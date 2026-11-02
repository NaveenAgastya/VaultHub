import { Link, useLocation } from "react-router-dom";
import { Box, Text } from "@mantine/core";
import { HelpCircle, Info, Star, Upload, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function MobileNav() {
  const location = useLocation();
  const { user } = useAuth();

  const groupTarget = user ? "/dashboard" : "/auth";

  const tabs = [
    { to: "/", label: "Send", icon: Upload },
    { to: groupTarget, label: "Groups", icon: Users },
    { to: "/how", label: "How", icon: Info },
    { to: "/faq", label: "FAQ", icon: HelpCircle },
    { to: "/feedback", label: "Rate", icon: Star },
  ];

  return (
    <Box
      hiddenFrom="md"
      component="nav"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        background: "var(--mantine-color-body)",
        borderTop: "1px solid var(--mantine-color-default-border)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <Box style={{ display: "flex" }}>
        {tabs.map((t) => {
          const active = location.pathname === t.to || (t.label === "Groups" && (location.pathname === "/dashboard" || location.pathname === "/auth"));
          const Icon = t.icon;
          return (
            <Link
              key={t.label}
              to={t.to}
              style={{
                flex: 1,
                textDecoration: "none",
                padding: "12px 0 10px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
                minHeight: 52,
              }}
            >
              <Icon
                size={22}
                style={{
                  color: active ? "var(--mantine-color-brand-7)" : "var(--mantine-color-dimmed)",
                }}
              />
              <Text fz={11} fw={active ? 700 : 500} c={active ? "brand-7" : "dimmed"}>
                {t.label}
              </Text>
            </Link>
          );
        })}
      </Box>
    </Box>
  );
}

export default MobileNav;
