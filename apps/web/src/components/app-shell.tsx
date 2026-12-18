import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";

const queryClient = new QueryClient();

export function AppShell() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-background text-foreground">
        <header className="border-b px-6 py-4">
          <h1 className="text-lg font-semibold">Panthera Bot</h1>
        </header>
        <main className="p-6">
          <Outlet />
        </main>
      </div>
    </QueryClientProvider>
  );
}
