import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Branch } from "@/types/calls-api";
import type { Paginated } from "@/types";

export function useBranches() {
  return useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data } = await api.get<Paginated<Branch>>("/branches/", { params: { page_size: 100 } });
      return data;
    },
  });
}
