"use client";

import type { ComponentProps } from "react";
import { RegistrationExperience } from "../../../events-original/components/RegistrationExperience";
import { useMiniAppLaunch } from "./telegram-shell";

export function MiniAppRegistration(props: ComponentProps<typeof RegistrationExperience>) {
  const { eventReceipts, rememberReceipt } = useMiniAppLaunch();
  const id = props.event.id;
  return (
    <RegistrationExperience {...props} key={id} mini initialReceipt={eventReceipts.get(id)}
      onReceiptChange={(receipt) => rememberReceipt(id, receipt)} />
  );
}
