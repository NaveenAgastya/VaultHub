import { useState } from "react";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  NumberInput,
  Paper,
  PasswordInput,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
} from "@mantine/core";
import { Copy, Clock, Download, File as FileIcon, KeyRound, X } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { generateStrongPassword, validatePassword } from "../../lib/password";
import { Illustration } from "../Illustration";

interface UploadOptionsProps {
  fileName: string;
  fileSizeLabel: string;
  maxDownloads: number;
  onMaxDownloadsChange: (n: number) => void;
  expirySeconds?: number;
  onExpirySecondsChange?: (s: number) => void;
  isEncrypted: boolean;
  onIsEncryptedChange: (v: boolean) => void;
  password: string;
  onPasswordChange: (v: string) => void;
  acceptedTerms: boolean;
  onAcceptedTermsChange: (v: boolean) => void;
  isWorking: boolean;
  isPaused?: boolean;
  onUpload: () => void;
  onRemoveFile: () => void;
  progress?: number;
  chatter?: string;
  onCancel?: () => void;
  onResume?: () => void;
  onCancelAndCleanup?: () => void;
  resumeLabel?: string | null;
}

function WorkingDots() {
  return (
    <>
      <style>{`
        @keyframes VaultHubDot { 0%,20% {opacity:0;} 40% {opacity:1;} 100% {opacity:0;} }
        .VaultHub-dot { display:inline-block; animation: VaultHubDot 1.2s infinite; margin-left: 1px; }
        .VaultHub-dot:nth-of-type(2) { animation-delay: .2s; }
        .VaultHub-dot:nth-of-type(3) { animation-delay: .4s; }
      `}</style>
      <span aria-hidden>
        <span className="VaultHub-dot">.</span>
        <span className="VaultHub-dot">.</span>
        <span className="VaultHub-dot">.</span>
      </span>
    </>
  );
}

const EXPIRY_PRESETS = [
  { value: "30", label: "30 Seconds" },
  { value: "300", label: "5 Minutes" },
  { value: "3600", label: "1 Hour" },
  { value: "86400", label: "1 Day (Default)" },
  { value: "604800", label: "7 Days" },
  { value: "2592000", label: "30 Days" },
  { value: "custom", label: "Custom Time (Seconds to Days)" },
];

const DOWNLOAD_PRESETS = [
  { value: "1", label: "1 download (Burn after reading)" },
  { value: "3", label: "3 downloads" },
  { value: "5", label: "5 downloads" },
  { value: "10", label: "10 downloads (Default)" },
  { value: "25", label: "25 downloads" },
  { value: "50", label: "50 downloads" },
  { value: "100", label: "100 downloads" },
  { value: "custom", label: "Custom download limit" },
];

export function UploadOptions(props: UploadOptionsProps) {
  const validation = validatePassword(props.password);
  const strongEnough = validation.valid;
  const hasInput = props.password.length > 0;
  const realProgress = Math.round(props.progress ?? 0);
  const hasRealProgress = realProgress > 0;

  // Expiry states
  const effectiveExpiry = props.expirySeconds ?? 86400;
  const matchedPreset = EXPIRY_PRESETS.find((p) => p.value === String(effectiveExpiry));
  const [expiryPreset, setExpiryPreset] = useState<string>(matchedPreset ? matchedPreset.value : "custom");
  const [customExpiryValue, setCustomExpiryValue] = useState<number>(30);
  const [customExpiryUnit, setCustomExpiryUnit] = useState<"seconds" | "minutes" | "hours" | "days">("minutes");

  // Downloads state
  const matchedDownloadPreset = DOWNLOAD_PRESETS.find((p) => p.value === String(props.maxDownloads));
  const [downloadPreset, setDownloadPreset] = useState<string>(matchedDownloadPreset ? matchedDownloadPreset.value : "custom");
  const [customDownloadValue, setCustomDownloadValue] = useState<number>(props.maxDownloads || 10);

  // Sync custom expiry calculation
  const handleCustomExpiryChange = (val: number, unit: "seconds" | "minutes" | "hours" | "days") => {
    const num = Math.max(1, Number(val) || 1);
    let totalSeconds = num;
    if (unit === "minutes") totalSeconds = num * 60;
    else if (unit === "hours") totalSeconds = num * 3600;
    else if (unit === "days") totalSeconds = num * 86400;

    // Enforce 5s to 30 days
    totalSeconds = Math.max(5, Math.min(30 * 86400, totalSeconds));
    props.onExpirySecondsChange?.(totalSeconds);
  };

  const handleExpiryPresetChange = (preset: string | null) => {
    const p = preset || "86400";
    setExpiryPreset(p);
    if (p !== "custom") {
      props.onExpirySecondsChange?.(parseInt(p, 10));
    } else {
      handleCustomExpiryChange(customExpiryValue, customExpiryUnit);
    }
  };

  const handleDownloadPresetChange = (preset: string | null) => {
    const p = preset || "10";
    setDownloadPreset(p);
    if (p !== "custom") {
      props.onMaxDownloadsChange(parseInt(p, 10));
    } else {
      props.onMaxDownloadsChange(customDownloadValue);
    }
  };

  const suggest = () => {
    props.onPasswordChange(generateStrongPassword());
    toast.success("Strong password suggested", { duration: 2500 });
  };

  const copyPassword = () => {
    navigator.clipboard.writeText(props.password);
    toast.success("Password copied", { duration: 2000 });
  };

  // Human readable expiry preview
  const formatExpiryPreview = (seconds: number) => {
    if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)} minute${Math.floor(seconds / 60) === 1 ? "" : "s"}`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hour${Math.floor(seconds / 3600) === 1 ? "" : "s"}`;
    return `${(seconds / 86400).toFixed(1).replace(".0", "")} day${seconds >= 172800 ? "s" : ""}`;
  };

  return (
    <>
      <Group justify="flex-end">
        <ActionIcon
          variant="subtle"
          color="gray"
          onClick={props.onRemoveFile}
          aria-label="Remove file"
          disabled={props.isWorking}
        >
          <X size={16} />
        </ActionIcon>
      </Group>

      <Illustration src="/illustrations/secure-password.svg" alt="Choosing a password" maxWidth={200} />

      {/* File summary */}
      <Group pb="md" style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
        <Paper
          w={40}
          h={40}
          radius="md"
          bg="rgba(239, 100, 48, 0.12)"
          c="var(--mantine-primary-color-filled, #EF6430)"
          style={{ display: "grid", placeItems: "center" }}
        >
          <FileIcon size={20} color="#EF6430" />
        </Paper>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text fw={600} lineClamp={1}>{props.fileName}</Text>
          <Text fz="xs" c="dimmed">{props.fileSizeLabel}</Text>
        </div>
      </Group>

      <Text fz="sm" c="dimmed" mt="md">
        Configure your security preferences, customizable expiration, and download limits:
      </Text>

      {/* Expiration & Rate limiting controls */}
      <SimpleGrid cols={{ base: 1, sm: 2 }} mt="xs">
        {/* Expiry Selector */}
        <Stack gap={4}>
          <Select
            label="Link expires after"
            leftSection={<Clock size={16} color="#EF6430" />}
            data={EXPIRY_PRESETS}
            value={expiryPreset}
            onChange={handleExpiryPresetChange}
            disabled={props.isWorking}
          />
          {expiryPreset === "custom" && (
            <Group gap="xs" mt={4} grow>
              <NumberInput
                size="xs"
                placeholder="Value"
                min={1}
                max={99999}
                value={customExpiryValue}
                onChange={(val) => {
                  const n = typeof val === "number" ? val : 1;
                  setCustomExpiryValue(n);
                  handleCustomExpiryChange(n, customExpiryUnit);
                }}
                disabled={props.isWorking}
              />
              <Select
                size="xs"
                data={[
                  { value: "seconds", label: "Seconds" },
                  { value: "minutes", label: "Minutes" },
                  { value: "hours", label: "Hours" },
                  { value: "days", label: "Days" },
                ]}
                value={customExpiryUnit}
                onChange={(u) => {
                  const unit = (u as any) || "minutes";
                  setCustomExpiryUnit(unit);
                  handleCustomExpiryChange(customExpiryValue, unit);
                }}
                disabled={props.isWorking}
              />
            </Group>
          )}
          <Text fz="xs" c="dimmed">
            Active for: <strong style={{ color: "#EF6430" }}>{formatExpiryPreview(effectiveExpiry)}</strong>
          </Text>
        </Stack>

        {/* Rate Limiting (Downloads) Selector */}
        <Stack gap={4}>
          <Select
            label="Download limit (Rate Limiting)"
            leftSection={<Download size={16} color="#EF6430" />}
            data={DOWNLOAD_PRESETS}
            value={downloadPreset}
            onChange={handleDownloadPresetChange}
            disabled={props.isWorking}
          />
          {downloadPreset === "custom" && (
            <NumberInput
              size="xs"
              mt={4}
              placeholder="Enter download count (e.g. 50)"
              min={1}
              max={100000}
              value={customDownloadValue}
              onChange={(val) => {
                const n = typeof val === "number" ? val : 10;
                setCustomDownloadValue(n);
                props.onMaxDownloadsChange(n);
              }}
              disabled={props.isWorking}
            />
          )}
          <Text fz="xs" c="dimmed">
            Limit: <strong style={{ color: "#EF6430" }}>{props.maxDownloads} download{props.maxDownloads === 1 ? "" : "s"}</strong>
          </Text>
        </Stack>
      </SimpleGrid>

      {/* Encryption switch and password */}
      <Paper withBorder radius="md" p="md" mt="md">
        <Switch
          label="Encrypt file (AES-256-GCM)"
          description="Locked on your device before upload. VaultHub cannot access your data."
          checked={props.isEncrypted}
          onChange={(e) => props.onIsEncryptedChange(e.currentTarget.checked)}
          disabled={props.isWorking}
          color="orange"
        />
        {props.isEncrypted && (
          <Stack gap="xs" mt="sm">
            <PasswordInput
              label="Password"
              placeholder="Min 8 chars, upper, lower, number & symbol"
              value={props.password}
              onChange={(e) => props.onPasswordChange(e.currentTarget.value)}
              error={hasInput && !strongEnough ? validation.message : undefined}
              disabled={props.isWorking}
            />
            {strongEnough && <Text fz="xs" c="green">✓ {validation.message}</Text>}
            <Group gap={8} mt={4}>
              <Button
                size="compact-xs"
                variant="light"
                color="orange"
                radius="md"
                leftSection={<KeyRound size={12} />}
                onClick={suggest}
                disabled={props.isWorking}
              >
                Suggest strong password
              </Button>
              {props.password && (
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="green"
                  radius="md"
                  leftSection={<Copy size={12} />}
                  onClick={copyPassword}
                  disabled={props.isWorking}
                >
                  Copy
                </Button>
              )}
            </Group>
          </Stack>
        )}
      </Paper>

      <Checkbox
        mt="md"
        color="orange"
        label={
          <Text fz="sm" component="span">
            I agree to the{" "}
            <Link to="/terms" style={{ color: "#EF6430", textDecoration: "underline" }}>
              Terms
            </Link>{" "}
            and{" "}
            <Link to="/privacy" style={{ color: "#EF6430", textDecoration: "underline" }}>
              Privacy Policy
            </Link>
          </Text>
        }
        checked={props.acceptedTerms}
        onChange={(e) => props.onAcceptedTermsChange(e.currentTarget.checked)}
        disabled={props.isWorking}
      />

      {/* Dynamic Button / Progress Area */}
      {props.isWorking && !props.isPaused ? (
        <Paper withBorder radius="md" p="md" mt="md" bg="rgba(239, 100, 48, 0.05)">
          <Group justify="space-between" mb={6}>
            <Text fz="sm" fw={600} c="dimmed" lineClamp={1}>
              {props.chatter || "Uploading"}
              <WorkingDots />
            </Text>
            <Group gap={8}>
              <Text fz="xs" c="dimmed" fw={700}>
                {realProgress}%
              </Text>
              <ActionIcon
                variant="light"
                color="red"
                size="sm"
                onClick={props.onCancel}
                title="Hide progress (upload continues)"
              >
                <X size={14} />
              </ActionIcon>
            </Group>
          </Group>
          {hasRealProgress ? (
            <Progress value={realProgress} size={8} radius="xl" color="#EF6430" animated />
          ) : (
            <Progress value={100} size={8} radius="xl" color="orange" striped animated />
          )}
        </Paper>
      ) : props.isPaused ? (
        <Paper withBorder radius="md" p="md" mt="md" bg="rgba(239, 100, 48, 0.08)">
          <Text fz="sm" fw={600} c="orange" mb="md" ta="center">
            Uploading... (still running in background)
          </Text>
          <Group justify="center" gap="xs">
            <Button size="sm" color="orange" onClick={props.onResume}>
              Resume Upload
            </Button>
            <Button size="sm" color="red" variant="light" onClick={props.onCancelAndCleanup}>
              Cancel Upload
            </Button>
          </Group>
        </Paper>
      ) : (
        <Button
          fullWidth
          size="md"
          mt="md"
          color="orange"
          style={{ backgroundColor: "#EF6430" }}
          disabled={!props.acceptedTerms || (props.isEncrypted && !strongEnough)}
          onClick={props.onUpload}
        >
          {props.resumeLabel ?? "Upload"}
        </Button>
      )}
    </>
  );
}

export default UploadOptions;
