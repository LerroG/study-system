import { createContext, useContext } from "react";

export const PlannerDateContext = createContext("");

export function usePlannerDate() {
  return useContext(PlannerDateContext);
}
