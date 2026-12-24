import { useTranslation } from "react-i18next";

import { useToast } from "@/hooks/use-toast";
import { useConnection } from "@/hooks/useConnection";
import { useRebootBMCMutation } from "@/lib/api/set";

/**
 * Close the dialog, then send the reboot.
 *
 * The dialog used to stay open over the request. When the board had already
 * stopped answering, the error toast came up behind the backdrop. Every
 * caller closes first, so the spinner inside the dialog never shows, and
 * this hook keeps that order.
 */
export function useRebootBmc(close: () => void) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { expectReboot } = useConnection();
  const { mutate, isPending } = useRebootBMCMutation();

  const reboot = (after?: () => void) => {
    close();
    mutate(undefined, {
      onSuccess: () => {
        after?.();
        expectReboot();
        toast({
          title: t("info.rebootButton"),
          description: t("info.rebootSuccess"),
        });
      },
    });
  };

  return { reboot, isPending };
}
