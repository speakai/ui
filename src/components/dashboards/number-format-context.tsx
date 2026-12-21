import { createContext, useContext, type ReactNode } from "react";

/**
 * The dashboard's own rounding (`spec.format.decimals`). Undefined keeps each
 * widget's default, so a dashboard that never sets it renders exactly as before.
 */
const DashboardDecimalsContext = createContext<number | undefined>(undefined);

export function DashboardNumberFormatProvider({
  decimals,
  children,
}: {
  decimals?: number;
  children: ReactNode;
}) {
  return <DashboardDecimalsContext.Provider value={decimals}>{children}</DashboardDecimalsContext.Provider>;
}

export function useDashboardDecimals(): number | undefined {
  return useContext(DashboardDecimalsContext);
}
