import { createFileRoute } from "@tanstack/react-router";
import { HealthStatus } from "../features/health/health-status";

export const Route = createFileRoute("/")({ component: HealthStatus });
