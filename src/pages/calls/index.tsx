import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  MessageCircle,
  PhoneIncoming,
  PhoneOutgoing,
  PlayCircle,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DateRange } from "@/components/date-range";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DailyBarChart } from "@/components/charts";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useAuth } from "@/context/auth";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { useBranches } from "@/hooks/use-branches";
import { useCall, useCallTeam, useCalls, useCallsSummary } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { apiErrorMessage } from "@/lib/api";
import { localToday } from "@/lib/seats";
import { formatDateTime, formatDue, formatDuration, formatPhone } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { callsService } from "@/services/calls.service";
import type { ApiCall, Branch, CallsFilters } from "@/types/calls-api";

const PAGE_SIZE = 20;
const COLS = 9;

type SortState = { field: "call_timestamp" | "duration_seconds"; dir: "asc" | "desc" };
type DatePreset = "all" | "today" | "last7" | "month" | "custom";

function parseSort(value: string | null): SortState {
  const [field, dir] = (value ?? "").split(":");
  if (field !== "call_timestamp" && field !== "duration_seconds") {
    return { field: "call_timestamp", dir: "desc" };
  }
  return { field, dir: dir === "asc" ? "asc" : "desc" };
}

function datePartsFromIso(value: string): { year: number; month: number; day: number } {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
}

function presetFromDates(from: string, to: string): DatePreset {
  if (!from && !to) return "all";
  if (!from || !to) return "custom";
  if (from === to) {
    const today = localToday();
    if (from === today) return "today";
  }
  const start = datePartsFromIso(from);
  const today = datePartsFromIso(localToday());
  const last7Start = new Date(today.year, today.month - 1, today.day - 6);
  const last7 = `${last7Start.getFullYear()}-${String(last7Start.getMonth() + 1).padStart(2, "0")}-${String(last7Start.getDate()).padStart(2, "0")}`;
  if (from === last7 && to === localToday()) return "last7";
  const monthStart = `${start.year}-${String(start.month).padStart(2, "0")}-01`;
  if (from === monthStart && to === localToday()) return "month";
  return "custom";
}

/** 90 → "1 min 30 sec", 8100 → "2 h 15 min". */
function talkTime(seconds: number | undefined) {
  if (!seconds) return "0 min";
  if (seconds < 3600) return formatDuration(seconds);
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function Kpi({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number | undefined;
  sub?: string;
  loading: boolean;
}) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">
          {label}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p className="text-2xl font-semibold tabular-nums">{value ?? 0}</p>
            {sub && <p className="text-muted-foreground mt-1 text-xs">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SortHeader({
  field,
  label,
  sort,
  onSort,
  className,
}: {
  field: SortState["field"];
  label: string;
  sort: SortState;
  onSort: (field: SortState["field"]) => void;
  className?: string;
}) {
  const active = sort.field === field;
  const Icon = active ? (sort.dir === "desc" ? ArrowDown : ArrowUp) : ArrowUpDown;
  return (
    <TableHead className={className}>
      <button
        type="button"
        className="inline-flex items-center gap-1 font-inherit uppercase tracking-wide hover:text-foreground"
        onClick={() => onSort(field)}
      >
        {label}
        <Icon className={cn("size-3.5", active ? "text-foreground" : "text-muted-foreground")} />
      </button>
    </TableHead>
  );
}

function CallRow({
  call,
  onOpen,
}: {
  call: ApiCall;
  onOpen: (id: number) => void;
}) {
  const outbound = call.direction === "outbound";
  const whatsapp = call.direction === "whatsapp";
  const DirectionIcon = whatsapp ? MessageCircle : outbound ? PhoneOutgoing : PhoneIncoming;
  return (
    <TableRow
      className="cursor-pointer hover:bg-muted/50"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a,button")) return;
        onOpen(call.id);
      }}
    >
      <TableCell className="pl-6 whitespace-nowrap">{formatDateTime(call.call_timestamp)}</TableCell>
      <TableCell>
        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
          {call.lead_name}
        </Link>
        <p className="text-muted-foreground text-xs">
          {call.lead_reference_number && (
            <span className="font-mono">{call.lead_reference_number}</span>
          )}
          {call.lead_reference_number && call.phone_number ? " · " : ""}
          {call.phone_number ? formatPhone(call.phone_number) : ""}
        </p>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          <DirectionIcon
            className={cn("size-4", outbound ? "text-brand" : "text-emerald-600")}
          />
          {whatsapp ? "WhatsApp" : outbound ? "Outbound" : "Inbound"}
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          {formatDuration(call.duration_seconds)}
          {call.recording && (
            <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
          )}
          {call.recording_url && (
            <a
              href={call.recording_url}
              target="_blank"
              rel="noreferrer"
              aria-label="Recording"
              title="Recording"
              className="text-muted-foreground hover:text-foreground"
            >
              <PlayCircle className="size-4" />
            </a>
          )}
        </span>
      </TableCell>
      <TableCell>
        {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="text-muted-foreground max-w-[16rem]">
        {call.notes ? (
          <span className="line-clamp-2" title={call.notes}>
            {call.notes}
          </span>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="text-muted-foreground max-w-[14rem] pr-6">
        {call.next_followup_at || call.next_action ? (
          <>
            {call.next_followup_at && (
              <p className="text-foreground whitespace-nowrap">{formatDue(call.next_followup_at)}</p>
            )}
            {call.next_action && (
              <p className="line-clamp-2 text-xs" title={call.next_action}>
                {call.next_action}
              </p>
            )}
          </>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="pr-6 text-right">
        <Button variant="ghost" size="sm" onClick={() => onOpen(call.id)}>
          <Eye /> Details
        </Button>
      </TableCell>
    </TableRow>
  );
}

function Pager({
  page,
  count,
  onPage,
}: {
  page: number;
  count: number;
  onPage: (next: number) => void;
}) {
  if (count <= PAGE_SIZE) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const start = count === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, count);
  return (
    <div className="bg-muted/50 flex items-center justify-between border-t px-6 py-3">
      <span className="text-muted-foreground text-sm">
        Showing {start}–{end} of {count} calls
      </span>
      <div className="flex items-center gap-2">
        <Button aria-keyshortcuts="[" aria-label="Previous page" variant="ghost" size="icon" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft />
        </Button>
        <span className="text-muted-foreground text-sm">
          {page} / {totalPages}
        </span>
        <Button aria-keyshortcuts="]" aria-label="Next page"
          variant="ghost"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}

function CallPanelContent({ call }: { call: ApiCall }) {
  const whatsapp = call.direction === "whatsapp";
  const inbound = call.direction === "inbound";
  const DirectionIcon = whatsapp ? MessageCircle : inbound ? PhoneIncoming : PhoneOutgoing;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lead">
          <Link to={`/leads/${call.lead}`} className="font-medium hover:underline">
            {call.lead_name}
          </Link>
          <p className="text-muted-foreground mt-1">
            {call.lead_reference_number && <span className="font-mono">{call.lead_reference_number}</span>}
            {call.lead_reference_number && call.phone_number ? " · " : ""}
            {call.phone_number ? formatPhone(call.phone_number) : "—"}
          </p>
        </Field>
        <Field label="When">{formatDateTime(call.call_timestamp)}</Field>
        <Field label="Direction">
          <span className="inline-flex items-center gap-1.5">
            <DirectionIcon className="size-4" />
            {whatsapp ? "WhatsApp" : inbound ? "Inbound" : "Outbound"}
          </span>
        </Field>
        <Field label="Duration">{formatDuration(call.duration_seconds)}</Field>
        <Field label="Outcome">{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</Field>
        <Field label="Caller">{call.caller || "—"}</Field>
        <Field label="Logged by">{call.created_by_name || "—"}</Field>
        <Field label="Phone">{call.phone_number ? formatPhone(call.phone_number) : "—"}</Field>
      </div>

      <Field label="Notes">
        {call.notes ? <p className="whitespace-pre-wrap">{call.notes}</p> : "—"}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Next follow-up">{formatDue(call.next_followup_at)}</Field>
        <Field label="Next action">{call.next_action || "—"}</Field>
      </div>

      <Field label="Recording">
        {call.recording ? (
          <div className="space-y-2">
            <CallRecordingPlayer
              leadId={call.lead}
              callId={call.id}
              seconds={call.recording.duration_seconds}
            />
            <p className="text-muted-foreground text-xs">
              {formatDuration(call.recording.duration_seconds)} ·{" "}
              {Math.round(call.recording.size_bytes / 1024)} KB
            </p>
          </div>
        ) : call.recording_url ? (
          <a
            href={call.recording_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium hover:underline"
          >
            <PlayCircle className="size-4" /> Open recording
          </a>
        ) : (
          "No recording."
        )}
      </Field>

      <div className="flex flex-wrap gap-2">
        <Link to={`/leads/${call.lead}`}>
          <Button variant="outline" size="sm">
            Open lead
          </Button>
        </Link>
        <Link to={`/calls/${call.id}`}>
          <Button variant="ghost" size="sm">
            Open full page
          </Button>
        </Link>
      </div>
    </div>
  );
}

export default function CallsPage() {
  const users = useUsers(1, 100, "", true);
  const { can } = useRole();
  const { user } = useAuth();
  const branchesQ = useBranches();
  const statusesQ = useLeadStatuses();
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();
  const initialFrom = params.get("from") ?? "";
  const initialTo = params.get("to") ?? "";
  const initialQuery = (params.get("q") ?? "").trim();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [debounced, setDebounced] = useState(initialQuery);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [direction, setDirection] = useState(params.get("direction") ?? "all");
  const [outcome, setOutcome] = useState(params.get("outcome") ?? "all");
  const [by, setBy] = useState(params.get("by") ?? params.get("created_by") ?? "all");
  const [branch, setBranch] = useState(params.get("branch") ?? "all");
  const [page, setPage] = useState(() => Number(params.get("page") ?? 1) || 1);
  const [sort, setSort] = useState<SortState>(() => parseSort(params.get("sort")));
  const [datePreset, setDatePreset] = useState<DatePreset>(() => presetFromDates(initialFrom, initialTo));
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (datePreset === "custom") return;
    const today = localToday();
    const start = new Date(`${today}T00:00:00`);
    if (datePreset === "last7") start.setDate(start.getDate() - 6);
    if (datePreset === "month") start.setDate(1);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    setFrom(datePreset === "all" ? "" : iso(start));
    setTo(datePreset === "all" ? "" : today);
  }, [datePreset]);

  const filterKey = [debounced, from, to, direction, outcome, by, branch].join("\u0000");
  const firstFilter = useRef(true);
  useEffect(() => {
    if (firstFilter.current) {
      firstFilter.current = false;
      return;
    }
    setPage(1);
  }, [filterKey]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debounced) next.set("q", debounced);
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    if (direction !== "all") next.set("direction", direction);
    if (outcome !== "all") next.set("outcome", outcome);
    if (by !== "all") next.set("by", by);
    if (branch !== "all") next.set("branch", branch);
    if (page > 1) next.set("page", String(page));
    if (sort.field !== "call_timestamp" || sort.dir !== "desc") {
      next.set("sort", `${sort.field}:${sort.dir}`);
    }
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [debounced, from, to, direction, outcome, by, branch, page, sort, params, setParams]);

  const filters: CallsFilters = useMemo(
    () => ({
      search: debounced || undefined,
      date_from: from || undefined,
      date_to: to || undefined,
      direction: direction === "all" ? undefined : (direction as CallsFilters["direction"]),
      outcome: outcome === "all" ? undefined : outcome,
      created_by: by === "all" ? undefined : Number(by),
      branch: branch === "all" ? undefined : Number(branch),
    }),
    [debounced, from, to, direction, outcome, by, branch],
  );

  const list = useCalls({ ...filters, page, page_size: PAGE_SIZE, ordering: `${sort.field}:${sort.dir}` });
  const summary = useCallsSummary(filters);
  const team = useCallTeam(filters);
  const s = summary.data;
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;
  const panel = useCall(selectedId ?? 0, selectedId != null);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  const hasFilters = Boolean(
    debounced || from || to || direction !== "all" || outcome !== "all" || by !== "all" || branch !== "all",
  );

  function onFromChange(value: string) {
    setFrom(value);
    setDatePreset("custom");
  }

  function onToChange(value: string) {
    setTo(value);
    setDatePreset("custom");
  }

  function onSort(field: SortState["field"]) {
    setSort((prev) => ({
      field,
      dir: prev.field === field && prev.dir === "desc" ? "asc" : "desc",
    }));
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setFrom("");
    setTo("");
    setDirection("all");
    setOutcome("all");
    setBy("all");
    setBranch("all");
    setDatePreset("all");
    setPage(1);
  }

  async function exportCalls(fileType: "csv" | "xlsx") {
    setExporting(fileType);
    try {
      await callsService.export(filters, fileType);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not export calls."));
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> Add call
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={exporting !== null}>
                {exporting ? (
                  <>
                    <Loader2 className="animate-spin" /> Exporting...
                  </>
                ) : (
                  <>
                    <Download /> Export
                  </>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => exportCalls("csv")} disabled={exporting !== null}>
                CSV (.csv)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportCalls("xlsx")} disabled={exporting !== null}>
                Excel (.xlsx)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Calls"
          value={count}
          sub={s && `${s.outbound} outbound · ${s.inbound} inbound`}
          loading={summary.isLoading}
        />
        <Kpi
          label="Connection rate"
          value={s?.connection_rate != null ? `${s.connection_rate}%` : "—"}
          sub={`${s?.connected ?? 0} of ${count} connected`}
          loading={summary.isLoading}
        />
        <Kpi label="Talk time" value={talkTime(s?.talk_seconds)} loading={summary.isLoading} />
        <Kpi
          label="Average call"
          value={s?.average_seconds ? formatDuration(s.average_seconds) : "—"}
          loading={summary.isLoading}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between pb-3">
          <div>
            <CardTitle>Calls per day</CardTitle>
            <CardDescription>Nepal time</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {summary.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : summary.isError ? (
            <p className="text-muted-foreground text-sm">Could not load calls per day.</p>
          ) : (
            <DailyBarChart
              data={(s?.daily ?? []).map((day) => ({ date: day.day, value: day.calls }))}
              unit={["call", "calls"]}
              emptyText="No calls in this period"
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardDescription>Who called most for the current filters</CardDescription>
        </CardHeader>
        <CardContent>
          {team.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : (team.data ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">No calls yet.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16 pl-6">#</TableHead>
                      <TableHead>Caller</TableHead>
                      <TableHead className="text-right">Calls</TableHead>
                      <TableHead className="text-right">Talk time</TableHead>
                      <TableHead className="pr-6 text-right">Average</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(team.data ?? []).slice(0, 10).map((row, index) => (
                      <TableRow key={row.created_by ?? "unassigned"}>
                        <TableCell className="pl-6 text-muted-foreground tabular-nums">
                          {index + 1}
                        </TableCell>
                        <TableCell className="font-medium">{row.user_name}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.calls}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {talkTime(row.talk_seconds)}
                        </TableCell>
                        <TableCell className="pr-6 text-right tabular-nums">
                          {formatDuration(row.average_seconds)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {(team.data?.length ?? 0) > 10 && (
                <p className="text-muted-foreground mt-2 text-xs">
                  Showing top 10 of {team.data?.length ?? 0} callers.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search calls…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search calls"
            />
          </div>
          <Select value={datePreset} onValueChange={(v) => setDatePreset(v as DatePreset)}>
            <SelectTrigger className="w-40" aria-label="Date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="last7">Last 7 days</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
          <DateRange from={from} to={to} onFromChange={onFromChange} onToChange={onToChange} />
          <Select value={direction} onValueChange={setDirection}>
            <SelectTrigger className="w-36" aria-label="Direction">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All directions</SelectItem>
              <SelectItem value="outbound">Outbound</SelectItem>
              <SelectItem value="inbound">Inbound</SelectItem>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
            </SelectContent>
          </Select>
          <Select value={outcome} onValueChange={setOutcome}>
            <SelectTrigger className="w-44" aria-label="Outcome">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All outcomes</SelectItem>
              {(statusesQ.data?.results ?? []).map((st) => (
                <SelectItem key={st.id} value={st.name}>
                  {st.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(users.data?.results.length ?? 0) > 0 && (
            <Select value={by} onValueChange={setBy}>
              <SelectTrigger className="w-44" aria-label="Logged by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Everyone</SelectItem>
                {users.data?.results.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {user?.is_staff && (
            <Select value={branch} onValueChange={setBranch}>
              <SelectTrigger className="w-44" aria-label="Branch">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All branches</SelectItem>
                {(branchesQ.data?.results ?? []).map((b: Branch) => (
                  <SelectItem key={b.id} value={String(b.id)}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X /> Clear Filters
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHeader
                  field="call_timestamp"
                  label="When"
                  sort={sort}
                  onSort={onSort}
                  className="pl-6"
                />
                <TableHead>Lead</TableHead>
                <TableHead>Direction</TableHead>
                <SortHeader field="duration_seconds" label="Duration" sort={sort} onSort={onSort} />
                <TableHead>Outcome</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead>Next follow-up</TableHead>
                <TableHead className="pr-6">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isLoading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={COLS} className="pl-6">
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!list.isLoading && list.isError && (
                <TableRow>
                  <TableCell colSpan={COLS} className="pl-6 py-8 text-center">
                    <p className="text-sm">Could not load calls.</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      onClick={() => void list.refetch()}
                    >
                      Try again
                    </Button>
                  </TableCell>
                </TableRow>
              )}
              {!list.isLoading && !list.isError && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS} className="pl-6 py-10 text-center">
                    <p className="text-sm">
                      {hasFilters ? "No calls match these filters." : "No calls yet."}
                    </p>
                    {hasFilters && (
                      <Button variant="ghost" size="sm" className="mt-2" onClick={clearFilters}>
                        Clear Filters
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
                <CallRow key={c.id} call={c} onOpen={setSelectedId} />
              ))}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} count={count} onPage={setPage} />
      </div>

      <Sheet open={selectedId != null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent side="right" className="sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Call details</SheetTitle>
            <SheetDescription>The full record for this call.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            {panel.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : panel.isError || !panel.data ? (
              <div className="space-y-3">
                <p className="text-sm">Could not load this call.</p>
                <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}>
                  Close
                </Button>
              </div>
            ) : (
              <CallPanelContent call={panel.data} />
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  );
}
