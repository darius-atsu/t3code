import { createFileRoute } from "@tanstack/react-router";

import { DstktopPage } from "../components/dstktop/DstktopPage";

// Fork-only: the owner's dstktop work desk (components/dstktop).
export const Route = createFileRoute("/_chat/dstktop")({
  component: DstktopPage,
});
