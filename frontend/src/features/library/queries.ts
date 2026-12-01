import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateLibraryWorkspaceInput, LibraryCatalog, LibraryImportResult } from "@deep-notes/shared";
import { sourceKey } from "@/features/notebooks/queries";
import { api, jsonBody } from "@/lib/api";

export const libraryKey = ["library"] as const;

export function useLibrary() {
  // the catalog ships with the server and only changes with a release
  return useQuery({ queryKey: libraryKey, queryFn: () => api<LibraryCatalog>("/library"), staleTime: 60 * 60_000 });
}

export function useCreateLibraryWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLibraryWorkspaceInput) => api<LibraryImportResult>("/library/workspaces", jsonBody("POST", input)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notebooks"] }),
  });
}

export function useImportLibraryItems(notebookId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemIds: string[]) => api<LibraryImportResult>(`/notebooks/${notebookId}/library`, jsonBody("POST", { itemIds })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sourceKey(notebookId) }),
  });
}

export const languageLabel = { id: "Bahasa Indonesia", en: "Bahasa Inggris" } as const;
