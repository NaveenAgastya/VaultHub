import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import {
  Card,
  Container,
  Title,
  Text,
  TextInput,
  PasswordInput,
  Button,
  Group,
  Stack,
  SegmentedControl,
  ThemeIcon,
  Box,
  Alert,
} from "@mantine/core";
import {
  LogIn,
  UserPlus,
  Users,
  ShieldCheck,
  ArrowLeft,
  Mail,
  Lock,
  User as UserIcon,
  AlertCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import Logo from "../components/Logo";

export default function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login, register, isLoading: authLoading } = useAuth();

  // If redirect target was passed, use it, else default to /dashboard
  const queryParams = new URLSearchParams(location.search);
  const defaultTab = queryParams.get("tab") === "register" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register">(defaultTab);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If user is already logged in, redirect straight to dashboard
  useEffect(() => {
    if (user && !authLoading) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, authLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Please fill in all required fields.");
      return;
    }

    if (mode === "register") {
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        toast.success("Welcome back!");
      } else {
        await register(email.trim(), password, name.trim());
        toast.success("Account created successfully!");
      }
      navigate("/dashboard", { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Container size="xs" py={{ base: "xl", sm: 50 }}>
      <Stack gap="xl">
        <Group justify="space-between" align="center">
          <Button
            component={Link}
            to="/"
            variant="subtle"
            color="gray"
            size="sm"
            leftSection={<ArrowLeft size={16} />}
          >
            Back to Home
          </Button>

          <Link to="/" style={{ textDecoration: "none" }}>
            <Logo />
          </Link>
        </Group>

        <Card
          radius="lg"
          p={{ base: "lg", sm: "xl" }}
          withBorder
          style={{
            background: "color-mix(in srgb, var(--mantine-color-body) 95%, transparent)",
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.06)",
          }}
        >
          <Stack gap="md">
            <Group gap="sm" justify="center">
              <ThemeIcon size={44} radius="md" color="brand" variant="light">
                <Users size={22} />
              </ThemeIcon>
              <div>
                <Title order={2} fz={{ base: 20, sm: 24 }} fw={700}>
                  Group Sharing Portal
                </Title>
                <Text fz="xs" c="dimmed">
                  Collaborate securely with end-to-end encrypted file vaults
                </Text>
              </div>
            </Group>

            <SegmentedControl
              value={mode}
              onChange={(val) => {
                setMode(val as "login" | "register");
                setError(null);
              }}
              data={[
                { label: "Sign In", value: "login" },
                { label: "Create Account", value: "register" },
              ]}
              fullWidth
              color="brand"
              radius="md"
              mt="xs"
            />

            {error && (
              <Alert icon={<AlertCircle size={16} />} color="red" radius="md" variant="light">
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit}>
              <Stack gap="sm">
                {mode === "register" && (
                  <TextInput
                    label="Full Name"
                    placeholder="e.g. Naveen Kumar"
                    leftSection={<UserIcon size={16} />}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    radius="md"
                  />
                )}

                <TextInput
                  required
                  label="Email Address"
                  placeholder="name@example.com"
                  type="email"
                  leftSection={<Mail size={16} />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  radius="md"
                />

                <PasswordInput
                  required
                  label="Password"
                  placeholder="Your secure password"
                  leftSection={<Lock size={16} />}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  radius="md"
                />

                {mode === "register" && (
                  <PasswordInput
                    required
                    label="Confirm Password"
                    placeholder="Repeat your password"
                    leftSection={<Lock size={16} />}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    radius="md"
                  />
                )}

                <Button
                  type="submit"
                  color="brand"
                  radius="md"
                  size="md"
                  fullWidth
                  loading={isSubmitting}
                  leftSection={mode === "login" ? <LogIn size={18} /> : <UserPlus size={18} />}
                  mt="sm"
                >
                  {mode === "login" ? "Sign In to Group Sharing" : "Create Account & Continue"}
                </Button>
              </Stack>
            </form>

            <Box
              p="sm"
              style={{
                borderRadius: "var(--mantine-radius-md)",
                border: "1px dashed var(--mantine-color-default-border)",
                background: "color-mix(in srgb, var(--mantine-color-brand-light) 40%, transparent)",
              }}
            >
              <Group gap="xs" align="flex-start" wrap="nowrap">
                <ShieldCheck size={18} color="var(--mantine-color-brand-6)" style={{ flexShrink: 0, marginTop: 2 }} />
                <Text fz="xs" c="dimmed">
                  <strong>Zero-Knowledge Security:</strong> Files shared within your groups are protected
                  with cryptographic keys. Only verified group members can access your shared vaults.
                </Text>
              </Group>
            </Box>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
