import { ArrowLeft, MessageCircle, PhoneIncoming, PhoneOutgoing, PlayCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCall } from "@/hooks/use-calls";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { formatDateTime, formatDue, formatDuration, formatPhone } from "@/lib/leads-format";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}

export default function CallDetailPage() {
  const { id = "" } = useParams();
  const callId = Number(id);
  const { data: call, isLoading, isError } = useCall(callId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-64" />
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !call) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Call not found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-muted-foreground text-sm">
            This call may have been deleted, or it is outside your branch.
          </p>
          <Link to="/calls">
            <Button variant="outline">
              <ArrowLeft /> Back to calls
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const whatsapp = call.direction === "whatsapp";
  const inbound = call.direction === "inbound";
  const DirectionIcon = whatsapp ? MessageCircle : inbound ? PhoneIncoming : PhoneOutgoing;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/calls">
          <Button variant="ghost">
            <ArrowLeft /> Back to calls
          </Button>
        </Link>
        <Link to={`/leads/${call.lead}`}>
          <Button variant="outline">Open lead</Button>
        </Link>
      </div>

      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Call details</h1>
        <p className="text-muted-foreground mt-1 text-sm">{formatDateTime(call.call_timestamp)}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Call</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Lead">
              <Link to={`/leads/${call.lead}`} className="font-medium hover:underline">
                {call.lead_name}
              </Link>
              <p className="text-muted-foreground mt-1">
                {call.lead_reference_number && (
                  <span className="font-mono">{call.lead_reference_number}</span>
                )}
                {call.lead_reference_number && call.phone_number ? " · " : ""}
                {call.phone_number ? formatPhone(call.phone_number) : "—"}
              </p>
            </Field>
            <Field label="Direction">
                <span className="inline-flex items-center gap-1.5">
                  <DirectionIcon className="size-4" />
                  {whatsapp ? "WhatsApp" : inbound ? "Inbound" : "Outbound"}
                </span>
              </Field>
            <Field label="Duration">{formatDuration(call.duration_seconds)}</Field>
            <Field label="Outcome">
              {call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}
            </Field>
            <Field label="Caller">{call.caller || "—"}</Field>
            <Field label="Phone">{call.phone_number ? formatPhone(call.phone_number) : "—"}</Field>
            <Field label="Logged by">{call.created_by_name ?? "—"}</Field>
            <Field label="Recorded at">{formatDateTime(call.created_at)}</Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            {call.notes ? (
              <p className="whitespace-pre-wrap text-sm">{call.notes}</p>
            ) : (
              <p className="text-muted-foreground text-sm">No notes.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recording</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {call.recording ? (
              <>
                <CallRecordingPlayer
                  leadId={call.lead}
                  callId={call.id}
                  seconds={call.recording.duration_seconds}
                />
                <p className="text-muted-foreground text-xs">
                  {formatDuration(call.recording.duration_seconds)} ·{" "}
                  {Math.round(call.recording.size_bytes / 1024)} KB
                </p>
              </>
            ) : call.recording_url ? (
              <a
                href={call.recording_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
              >
                <PlayCircle className="size-4" /> Open recording
              </a>
            ) : (
              <p className="text-muted-foreground text-sm">No recording.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Next steps</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Next follow-up">{formatDue(call.next_followup_at)}</Field>
          <Field label="Next action">{call.next_action ?? "—"}</Field>
        </CardContent>
      </Card>
    </div>
  );
}