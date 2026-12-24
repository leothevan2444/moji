import { Navigate } from "react-router";

/**
 * Legacy /tasks/triage deep link redirects to Tasks with the standalone
 * streaming triage modal opened in-place (`?triage=1`).
 */
export function Component() {
  return <Navigate replace to="/tasks?status=failed&triage=1" />;
}
