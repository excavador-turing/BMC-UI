import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import ConfirmationModal from "@/components/ConfirmationModal";
import LoadingButton from "@/components/LoadingButton";
import TextField from "@/components/TextField";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import UsageBar from "@/components/UsageBar";
import { useFlash } from "@/hooks/use-flash";
import { useRebootCopy } from "@/hooks/useRebootCopy";
import { isNoCardRefusal } from "@/lib/api/firmwarePage";
import { useSdCardPresenceQuery } from "@/lib/api/get";

/**
 * Upload a `.tpu`, in a dialog opened from the Available firmware card.
 *
 * It was an always-open card at the foot of the page. Uploading is rare --
 * most installs come from a source -- and the result of one is a new row in
 * the list the dialog is opened from, which is where the reader already is.
 *
 * Two things can happen to the image, and which is decided by the board:
 *
 * - With an SD card it is PARKED: written to the card and nothing else. It
 *   then appears in the list, and installing it is a separate, visible choice.
 * - Without one there is nowhere to park it, and the daemon refuses
 *   ("/mnt/sdcard is not mounted..."). The dialog then says so up front and
 *   installs directly: written to the spare slot and staged for the next boot,
 *   with the same reboot warning every other install ends in.
 *
 * The daemon has no field that says "a card is mounted" (see `sdCardPresent`),
 * so the card test is a hint. When it is wrong, or could not be made, the
 * refusal comes back as an error that stays in the dialog with an "Install
 * directly instead" beside it.
 *
 * The dialog CAN be closed while the image is uploading or being written. The
 * upload and the write that follows run in the page-wide flash state, not in
 * this dialog, so closing it touches neither; the Firmware page shows the same
 * progress beside the list while the dialog is shut. What both depend on is
 * the page staying open: the upload is a request this tab is sending, and
 * reloading or closing the tab ends it.
 */
export default function FirmwareUploadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState<{
    file: File;
    checksum?: string | null;
  }>();
  const { file, checksum } = selection ?? {};
  const [expectedChecksum, setExpectedChecksum] = useState<string>();
  const [confirmFlashModal, setConfirmFlashModal] = useState(false);
  // Set by "Install directly instead": the card test said there was one and
  // the daemon says there is not.
  const [forceDirect, setForceDirect] = useState(false);
  const {
    flashType,
    isFlashing,
    statusMessage,
    firmwareUpdateMutation,
    uploadProgress,
    firmwareError,
    clearFirmwareError,
    handleFirmwareUpload,
  } = useFlash();
  const copy = useRebootCopy();
  const card = useSdCardPresenceQuery(open);

  const busy = firmwareUpdateMutation.isPending || isFlashing;
  // Park unless the board says it has no card. Not knowing is not "no": the
  // old behaviour stands, and the refusal, if it comes, offers the way out.
  const park = !forceDirect && card.data !== false;
  const noCardRefusal = isNoCardRefusal(firmwareError);
  const enteredChecksum = expectedChecksum?.trim().toLowerCase() ?? "";
  const checksumError = enteredChecksum
    ? !/^[0-9a-f]{64}$/.test(enteredChecksum)
      ? t("firmwareUpgrade.checksumInvalid")
      : checksum && enteredChecksum !== checksum
        ? t("firmwareUpgrade.checksumMismatch")
        : undefined
    : undefined;
  const hashing = !!file && checksum === undefined;
  const canUpload =
    open && !!file && !busy && !card.isPending && !hashing && !checksumError;

  useEffect(() => {
    if (!file) return;

    const controller = new AbortController();
    const hash = sha256.create();
    const updateChecksum = (value: string | null) => {
      if (controller.signal.aborted) return;
      setSelection((current) =>
        current?.file === file ? { file, checksum: value } : current
      );
    };

    void file
      .stream()
      .pipeTo(
        new WritableStream<Uint8Array>({
          write(chunk) {
            hash.update(chunk);
          },
        }),
        { signal: controller.signal }
      )
      .then(() => updateChecksum(bytesToHex(hash.digest())))
      .catch(() => updateChecksum(null));

    return () => controller.abort();
  }, [file]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canUpload) setConfirmFlashModal(true);
  };

  const handleUpload = () => {
    if (!canUpload || !file) return;
    setConfirmFlashModal(false);
    handleFirmwareUpload({
      file,
      sha256: enteredChecksum || (checksum ?? undefined),
      park,
    });
  };

  const close = (next: boolean) => {
    if (!next) {
      setSelection(undefined);
      setExpectedChecksum(undefined);
      setConfirmFlashModal(false);
    }
    // While the board is busy, closing only hides this view: the page shows
    // the progress, and an error that arrives later is shown there too, so
    // neither is cleared here.
    if (!next && !busy) {
      // Closing is dismissing: the error was about an attempt nobody is
      // looking at any more.
      clearFirmwareError();
      setForceDirect(false);
    }
    onOpenChange(next);
  };

  const installDirectlyInstead = () => {
    clearFirmwareError();
    setForceDirect(true);
    setConfirmFlashModal(true);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {park
                ? t("firmwareUpgrade.parkButton")
                : t("firmwareUpgrade.directButton")}
            </DialogTitle>
            <DialogDescription>
              {park
                ? t("firmwareUpgrade.parkModalDescription")
                : card.data === false
                  ? t("firmwareUpgrade.directNoCard")
                  : t("firmwareUpgrade.directModalDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <TextField
                type="file"
                name="file"
                label={t("firmwareUpgrade.fileInput")}
                accept=".tpu,.tpu.xz,application/octet-stream"
                disabled={busy}
                onChange={(e) => {
                  const nextFile = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  setConfirmFlashModal(false);
                  setSelection(nextFile ? { file: nextFile } : undefined);
                }}
              />
              <TextField
                type="text"
                name="sha256"
                label={t("firmwareUpgrade.shaInput")}
                value={expectedChecksum ?? checksum ?? ""}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!checksumError}
                aria-describedby={
                  checksumError ? "firmware-checksum-error" : undefined
                }
                onChange={(e) => {
                  setConfirmFlashModal(false);
                  setExpectedChecksum(e.currentTarget.value);
                }}
                onBlur={() => {
                  if (!enteredChecksum) setExpectedChecksum(undefined);
                }}
              />
              {(hashing || checksum === null) && (
                <p className="text-sm" role="status">
                  {t(
                    hashing
                      ? "firmwareUpgrade.checksumPending"
                      : "firmwareUpgrade.checksumFailed"
                  )}
                </p>
              )}
              {checksumError && (
                <p
                  id="firmware-checksum-error"
                  className="text-sm text-destructive"
                  role="alert"
                >
                  {checksumError}
                </p>
              )}
              <div>
                <LoadingButton
                  type="submit"
                  disabled={!canUpload}
                  isLoading={
                    firmwareUpdateMutation.isPending ||
                    (isFlashing && flashType === "firmware")
                  }
                >
                  {park
                    ? t("firmwareUpgrade.parkButton")
                    : t("firmwareUpgrade.directButton")}
                </LoadingButton>
              </div>
              {uploadProgress && flashType === "firmware" && (
                <UsageBar
                  aria-label={t("firmwareUpgrade.ariaProgress")}
                  value={uploadProgress.pct}
                  label={`${uploadProgress.transferred}${
                    uploadProgress.total ? ` / ${uploadProgress.total}` : ""
                  }`}
                  pulsing={busy}
                />
              )}
              {/* A failure stays until it is dismissed, closed or retried: it
                used to be a toast, gone in seconds, and the only trace of why
                the upload did nothing. */}
              {firmwareError && (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <AlertTitle>{t("firmwareUpgrade.uploadFailed")}</AlertTitle>
                  <AlertDescription className="flex flex-col items-start gap-2">
                    <p>{firmwareError}</p>
                    {noCardRefusal && park && canUpload && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={installDirectlyInstead}
                      >
                        {t("firmwareUpgrade.installDirectly")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearFirmwareError}
                    >
                      {t("firmwareUpgrade.dismiss")}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {flashType === "firmware" && statusMessage && !firmwareError && (
                <div className="text-sm">{statusMessage}</div>
              )}
              {/* What closing this window does and does not do, said where
                the reader is deciding. */}
              {busy && (
                <p className="text-sm text-muted-foreground">
                  {t("firmwareUpgrade.uploadCanClose")}
                </p>
              )}
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmationModal
        isOpen={confirmFlashModal}
        onClose={() => setConfirmFlashModal(false)}
        onConfirm={handleUpload}
        title={
          park
            ? t("firmwareUpgrade.parkModalTitle")
            : t("firmwareUpgrade.directModalTitle")
        }
        message={
          park ? (
            t("firmwareUpgrade.parkModalDescription")
          ) : (
            <div className="flex flex-col gap-2">
              <p>{t("firmwareUpgrade.directModalDescription")}</p>
              {/* What the reboot that starts it does to the nodes, for this
                board revision: the same sentence the slots panel's Reboot
                button asks with. */}
              <p>{copy.upgrade}</p>
            </div>
          )
        }
      />
    </>
  );
}
