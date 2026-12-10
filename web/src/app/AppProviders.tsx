import { LoadingIndicator } from "../components/common/LoadingIndicator";
import { Suspense, type PropsWithChildren } from "react";
import { Provider } from "urql";
import { client } from "../graphql/client";
import { LocaleProvider } from "../i18n/LocaleProvider";
import "../i18n/i18n";
import { AuthGate } from "../components/auth/AuthGate";

export function AppProviders({ children }: PropsWithChildren) {
  return <Suspense fallback={<LoadingIndicator label="Moji" />}><LocaleProvider><AuthGate><Provider value={client}>{children}</Provider></AuthGate></LocaleProvider></Suspense>;
}
