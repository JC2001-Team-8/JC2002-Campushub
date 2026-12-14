import { useEffect, useRef, useState, type ReactNode } from "react";
import * as api from "../api";

export const card = "rounded-[20px] border border-[#e1e7ef] bg-white p-5";
export const action = "rounded-xl bg-[#175cd3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#124eaf] disabled:opacity-50";
export const field = "rounded-xl border border-[#d7e0eb] bg-white px-3 py-2 text-sm";
export const link = "text-sm font-semibold text-[#175cd3] hover:underline disabled:opacity-50";

const cny = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
export const formatCny = (value: number | string) => cny.format(Number(value));

export function errorMessage(error: unknown) {
  if (error instanceof api.ApiError && error.code === "AUTH_INVALID_CREDENTIALS") return "The current password is incorrect.";
  if (error instanceof api.ApiError && error.status === 401) return "Please log in again.";
  if (error instanceof api.ApiError && error.status === 403) return "You do not have permission to perform this action.";
  return error instanceof Error ? error.message : "The request failed. Please try again.";
}

export function useRemote<T>(load: () => Promise<T>, key: string | number | null, interval?: number) {
  const [result, setResult] = useState<{ key: typeof key; data?: T; error?: string }>();
  const [revision, setRevision] = useState(0);
  const loader = useRef(load);
  useEffect(() => { loader.current = load; }, [load]);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const data = await loader.current();
        if (live) setResult({ key, data });
      } catch (error) {
        if (live) setResult({ key, error: errorMessage(error) });
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = interval ? window.setInterval(() => { if (!document.hidden) void refresh(); }, interval) : undefined;
    return () => { live = false; window.clearInterval(timer); };
  }, [key, interval, revision]);
  const current = key !== null && result?.key === key ? result : undefined;
  return { data: current?.data, error: current?.error, loading: key !== null && !current, reload: () => { setResult(undefined); setRevision((value) => value + 1); } };
}

export function RequestState({ loading, error, retry }: { loading: boolean; error?: string; retry?: () => void }) {
  if (loading) return <p role="status" className="py-3 text-sm text-[#68768b]">Loading…</p>;
  if (!error) return null;
  return <div role="alert" className="my-3 rounded-xl bg-[#fff3f4] p-3 text-sm text-[#9f3540]">{error} {retry && <button className={link} onClick={retry}>Retry</button>}</div>;
}

export function BackendPage({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return <main className="mx-auto max-w-[1050px] px-4 pb-16 pt-8 sm:px-6">
    <button className={link} onClick={onBack}>← Back to Marketplace</button>
    <h1 className="mb-5 mt-4 text-2xl font-bold text-[#1e2e45]">{title}</h1>
    {children}
  </main>;
}

export function PageNav({ page, setPage, total, size }: { page: number; setPage: (page: number) => void; total: number; size: number }) {
  if (page === 0 && total <= size) return null;
  return <nav aria-label="Pagination" className="mt-4 flex items-center gap-4">
    <button className={link} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
    <span className="text-sm">Page {page + 1} of {Math.max(1, Math.ceil(total / size))}</span>
    <button className={link} disabled={(page + 1) * size >= total} onClick={() => setPage(page + 1)}>Next</button>
  </nav>;
}

export function NotificationCenter({ onBack, onRead }: { onBack: () => void; onRead: () => void }) {
  const [page, setPage] = useState(0);
  const list = useRemote(() => api.notifications.list(page), page);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function mark(id?: number) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.notifications.markRead(id === undefined ? undefined : [id]);
      list.reload();
      onRead();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <BackendPage title="Notifications" onBack={onBack}>
    <button className={action} disabled={busy || !list.data?.total} onClick={() => void mark()}>Mark all as read</button>
    <RequestState loading={list.loading} error={list.error} retry={list.reload} />
    <RequestState loading={false} error={error} />
    <ul className="mt-4 space-y-3">{list.data?.items.map((note) => <li key={note.id} className={card}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-bold">{note.title} {!note.isRead && <span className="ml-2 text-xs text-[#175cd3]">Unread</span>}</h2>
        {!note.isRead && <button className={link} disabled={busy} onClick={() => void mark(note.id)}>Mark as read</button>}
      </div>
      <p className="my-2 whitespace-pre-wrap text-sm">{note.body}</p>
      <time className="text-xs text-[#68768b]" dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleString()}</time>
    </li>)}</ul>
    {list.data?.total === 0 && <p className={card}>No notifications yet.</p>}
    {list.data && <PageNav page={page} setPage={setPage} total={list.data.total} size={list.data.size} />}
  </BackendPage>;
}

function ReviewEntry({ title, review }: { title: string; review: api.ReviewDto }) {
  return <article className="rounded-xl bg-[#f4f7fb] p-3 text-sm">
    <h3 className="font-semibold">{title} · {review.rating}/5</h3>
    {review.content && <p className="mt-2 whitespace-pre-wrap">{review.content}</p>}
    <time className="mt-2 block text-xs text-[#68768b]" dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString()}</time>
  </article>;
}

const reviewStates: Record<api.OrderReviewStatus["reviewStatus"], string> = {
  OPEN: "Open", BUYER_REVIEWED: "Buyer has reviewed", SELLER_REVIEWED: "Seller has reviewed",
  BOTH_REVIEWED: "Both parties have reviewed", WINDOW_CLOSED: "Review window closed",
};

export function OrderReviews({ orderId }: { orderId: number }) {
  const status = useRemote(() => api.reviews.order(orderId), orderId);
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const key = useRef<{ payload: string; id: string }>(null);
  async function submit() {
    if (busy) return;
    const body = { rating, content: content.trim() || undefined };
    const payload = JSON.stringify(body);
    if (key.current?.payload !== payload) key.current = { payload, id: api.newIdempotencyKey() };
    setBusy(true);
    setError(undefined);
    try {
      await api.reviews.createOrder(orderId, body, key.current.id);
      status.reload();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <section className={card}>
    <h2 className="font-bold">Order Reviews</h2>
    <RequestState loading={status.loading} error={status.error} retry={status.reload} />
    <RequestState loading={false} error={error} />
    {status.data && <div className="mt-3 space-y-3">
      <p className="text-sm">{reviewStates[status.data.reviewStatus]}{status.data.deadline && ` · Deadline ${new Date(status.data.deadline).toLocaleString()}`}</p>
      {status.data.myReview && <ReviewEntry title="Your review" review={status.data.myReview} />}
      {status.data.counterpartyReview && <ReviewEntry title="Their review" review={status.data.counterpartyReview} />}
      {status.data.canReview && <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <label className="grid gap-1 text-sm">Rating<select className={field} value={rating} onChange={(event) => setRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Comment<textarea className={field} maxLength={500} value={content} onChange={(event) => setContent(event.target.value)} /></label>
        <button className={action} disabled={busy}>Submit review</button>
      </form>}
      {!status.data.myReview && !status.data.canReview && <p className="text-sm text-[#68768b]">No review can be submitted for this order.</p>}
    </div>}
  </section>;
}


export function PagedResults<T>({ load, render, empty, revision = 0 }: {
  load: (page: number) => Promise<api.ApiPage<T>>;
  render: (item: T) => ReactNode;
  empty: string;
  revision?: number;
}) {
  const [page, setPage] = useState(0);
  const result = useRemote(() => load(page), `${page}:${revision}`);
  return <>
    <RequestState loading={result.loading} error={result.error} retry={result.reload} />
    {result.data && <>
      <div className="grid gap-3">{result.data.items.map(render)}</div>
      {!result.data.items.length && <p className={card}>{empty}</p>}
      <PageNav page={page} setPage={setPage} total={result.data.total} size={result.data.size} />
    </>}
  </>;
}

export function ReasonForm({ label, submit, onSuccess, maxLength = 1000 }: {
  label: string; submit: (reason: string, key: string) => Promise<unknown>; onSuccess: () => void; maxLength?: number;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const key = useRef<{ reason: string; id: string }>(null);
  async function save() {
    const value = reason.trim();
    if (!value || busy) return;
    if (key.current?.reason !== value) key.current = { reason: value, id: api.newIdempotencyKey() };
    setBusy(true);
    setError(undefined);
    try {
      await submit(value, key.current.id);
      setReason("");
      key.current = null;
      onSuccess();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <form className="mt-3 grid gap-2" onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <label className="grid gap-1 text-sm">{label} · Reason<textarea required className={field} value={reason} maxLength={maxLength} onChange={(event) => setReason(event.target.value)} /></label>
    <RequestState loading={false} error={error} />
    <button className={action} disabled={busy || !reason.trim()}>{busy ? "Submitting…" : label}</button>
  </form>;
}

export function ReportDetails({ report }: { report: api.ReportDto }) {
  return <div className="mt-3 space-y-2 text-sm">
    <h2 className="font-bold">{report.itemTitle}</h2>
    <p>{api.reportReasons[report.reason]} · {report.status}</p>
    {report.reporter && <p>Reported by: {report.reporter.nickname}</p>}
    {report.detail && <p className="whitespace-pre-wrap">{report.detail}</p>}
    {report.handleNote && <p>Outcome: {report.handleNote}</p>}
    {report.handledAt && <p>Handled: {new Date(report.handledAt).toLocaleString()}</p>}
  </div>;
}

export function MyReports({ onBack }: { onBack: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const detail = useRemote(() => api.reports.detail(selected!), selected);
  return <BackendPage title="My Reports" onBack={onBack}>
    {selected !== null ? <section className={card}>
      <button className={link} onClick={() => setSelected(null)}>← All reports</button>
      <RequestState loading={detail.loading} error={detail.error} retry={detail.reload} />
      {detail.data && <ReportDetails report={detail.data} />}
    </section> : <PagedResults load={api.reports.mine} empty="You have not submitted any reports." render={(report) =>
      <article key={report.id} className={card}><h2 className="font-bold">{report.itemTitle}</h2>
        <p className="my-2 text-sm">{api.reportReasons[report.reason]} · {report.status}</p>
        <button className={link} onClick={() => setSelected(report.id)}>View report #{report.id}</button>
      </article>} />}
  </BackendPage>;
}

export function PenaltyDetails({ penalty }: { penalty: api.PenaltyDto }) {
  return <div className="space-y-1 text-sm">
    <h2 className="font-bold">Penalty #{penalty.id} · {penalty.penaltyType}</h2>
    <p>{penalty.status}{penalty.endsAt && ` · Ends ${new Date(penalty.endsAt).toLocaleString()}`}</p>
    {penalty.itemId && <p>Item #{penalty.itemId}</p>}
    <p>{penalty.reason}</p>{penalty.liftReason && <p>Lift reason: {penalty.liftReason}</p>}
  </div>;
}

export function AppealDetails({ appeal }: { appeal: api.AppealDto }) {
  return <div className="space-y-1 text-sm">
    <h2 className="font-bold">Appeal #{appeal.id} · Penalty #{appeal.penaltyId}</h2>
    <p>{appeal.status} · {new Date(appeal.createdAt).toLocaleDateString()}</p>
    <p>{appeal.reason}</p>
    {appeal.resolutionNote && <p>Decision: {appeal.resolutionNote}</p>}
    {appeal.resolvedAt && <p>Resolved: {new Date(appeal.resolvedAt).toLocaleString()}</p>}
  </div>;
}

export function MyStanding({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<"penalties" | "appeals">("penalties");
  const [revision, setRevision] = useState(0);
  return <BackendPage title="Penalties & Appeals" onBack={onBack}>
    <div className="mb-4 flex gap-4">
      <button className={tab === "penalties" ? action : link} onClick={() => setTab("penalties")}>My penalties</button>
      <button className={tab === "appeals" ? action : link} onClick={() => setTab("appeals")}>My appeals</button>
    </div>
    {tab === "penalties" ? <PagedResults key="penalties" load={api.standing.penalties} revision={revision} empty="You have no penalties." render={(penalty) =>
      <article className={card} key={penalty.id}><PenaltyDetails penalty={penalty} />
        {penalty.status === "ACTIVE" && <ReasonForm label="Submit appeal" submit={(reason, key) => api.standing.appeal(penalty.id, reason, key)}
          onSuccess={() => { setRevision((value) => value + 1); setTab("appeals"); }} />}
      </article>} />
      : <PagedResults key="appeals" load={api.standing.appeals} revision={revision} empty="You have no appeals." render={(appeal) =>
        <article className={card} key={appeal.id}><AppealDetails appeal={appeal} /></article>} />}
  </BackendPage>;
}

export function ReceivedReviews({ onBack }: { onBack: () => void }) {
  const [page, setPage] = useState(0);
  const list = useRemote(() => api.reviews.received(page), page);
  return <BackendPage title="Received Reviews" onBack={onBack}>
    <RequestState loading={list.loading} error={list.error} retry={list.reload} />
    <div className="grid gap-3">{list.data?.items.map((review) => <ReviewEntry key={review.id} title={review.reviewer.nickname} review={review} />)}</div>
    {list.data?.total === 0 && <p className={card}>No published reviews yet.</p>}
    {list.data && <PageNav page={page} setPage={setPage} total={list.data.total} size={list.data.size} />}
  </BackendPage>;
}
