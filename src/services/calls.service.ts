import { api } from "@/lib/api";
import { fileNameFrom, saveBlob } from "@/lib/download";
import type { Paginated } from "@/types";
import type {
  ApiCall,
  CallTeamRow,
  CallsFilters,
  CallsParams,
  CallsSummary,
} from "@/types/calls-api";

/** Drops empty values so they don't reach the query string. */
function clean(params: object) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}

/** Calls across every lead, newest first. */
export const callsService = {
  async list(params: CallsParams) {
    const { data } = await api.get<Paginated<ApiCall>>("/calls/", { params: clean(params) });
    return data;
  },
  async summary(params: CallsFilters) {
    const { data } = await api.get<CallsSummary>("/calls/summary/", { params: clean(params) });
    return data;
  },
  async team(params: CallsFilters) {
    const { data } = await api.get<CallTeamRow[]>("/calls/team/", { params: clean(params) });
    return data;
  },
  async get(id: number) {
    const { data } = await api.get<ApiCall>(`/calls/${id}/`);
    return data;
  },
  async export(params: CallsFilters, fileType: "csv" | "xlsx") {
    const { data, headers } = await api.get(`/calls/export_csv/`, {
      params: clean({ ...params, file_type: fileType }),
      responseType: "blob",
    });
    const disposition =
      typeof headers?.get === "function" ? headers.get("content-disposition") : headers?.["content-disposition"];
    saveBlob(data, fileNameFrom(disposition, `calls.${fileType}`));
  },
};
