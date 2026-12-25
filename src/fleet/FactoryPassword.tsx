import { useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAccessQuery } from "@/lib/api/get";

/**
 * A board still on its factory password, as the fleet shows it.
 *
 * The daemon answers 403 to nearly everything until the password is changed,
 * the gateway's requests included, so a card or a tab would report a healthy
 * board as one that did not answer. `/bmc/access` is one of the few reads that
 * still works, and it says which board this is.
 *
 * `notice` is shown for such a board. `children` are then left out, unless
 * `keepChildren` says they are the page that changes the password.
 */
export function FactoryPasswordCheck({
  notice,
  keepChildren = false,
  children,
}: {
  notice: ReactNode;
  keepChildren?: boolean;
  children: ReactNode;
}) {
  const access = useAccessQuery();
  const client = useQueryClient();
  const factory = access.data?.factory_password === true;

  // Reads refused before the change stay failed in this board's cache, and a
  // tab opened afterwards would still show the failure. Ask them again.
  const was = useRef(factory);
  useEffect(() => {
    if (was.current && !factory) {
      void client.resetQueries({
        predicate: (query) => query.state.status === "error",
      });
    }
    was.current = factory;
  }, [factory, client]);

  // Two fixed places, so that the page is not remounted when the flag clears
  // while its form is still reporting success.
  return (
    <>
      {factory ? notice : null}
      {!factory || keepChildren ? children : null}
    </>
  );
}

export function FactoryPasswordNotice({
  onChangePassword,
}: {
  /** Absent on the page that has the password form itself. */
  onChangePassword?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Alert variant="warning">
      <TriangleAlert />
      <AlertTitle>{t("factoryPassword.title")}</AlertTitle>
      <AlertDescription>
        <p>{t("factoryPassword.why")}</p>
        {onChangePassword ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={onChangePassword}
          >
            {t("access.changePassword")}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
