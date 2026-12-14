import { useState } from "react";
import * as api from "../../api";
import { action, AppealDetails, card, field, link, PagedResults, PenaltyDetails, ReasonForm, ReportDetails, RequestState, useRemote } from "../../components/backendViews";

type AdminPage = "dashboard" | "users" | "reports" | "products" | "penalties" | "appeals" | "audit";

export function AdminBackend({ page, onNavigate }: { page: AdminPage; onNavigate: (page: AdminPage) => void }) {
  const [itemId, setItemId] = useState<number | null>(null);
  const openItem = (id: number) => { setItemId(id); onNavigate("products"); };
  switch (page) {
    case "dashboard": return <Dashboard onNavigate={onNavigate} />;
    case "users": return <Users onItem={openItem} />;
    case "products": return <Products initialId={itemId} />;
    case "reports": return <Reports onItem={openItem} />;
    case "appeals": return <Appeals />;
    case "penalties": return <Penalties />;
    case "audit": return <Audit />;
  }
}

function Dashboard({ onNavigate }: { onNavigate: (page: AdminPage) => void }) {
  const counts = useRemote(() => Promise.all([
    api.admin.users(0, undefined, 1), api.items.list(0, 1), api.admin.reports(0, "PENDING", 1),
    api.admin.appeals(0, "SUBMITTED", 1),
    Promise.all([api.admin.penalties(0, "ACTIVE", 1), api.admin.penalties(0, "APPEALING", 1)])
      .then(([active, appealing]) => ({ total: active.total + appealing.total })),
  ]), "dashboard");
  const metrics = [
    ["Users", "users"], ["Items for sale", "products"], ["Pending reports", "reports"],
    ["Pending appeals", "appeals"], ["Active penalties", "penalties"],
  ] as const;
  return <>
    <RequestState loading={counts.loading} error={counts.error} retry={counts.reload} />
    {counts.data && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{metrics.map(([label, page], index) =>
      <button key={label} className={`${card} text-left hover:border-[#175cd3]`} onClick={() => onNavigate(page)}>
        <span className="block text-sm">{label}</span><strong className="text-2xl text-[#175cd3]">{counts.data?.[index].total}</strong>
      </button>)}</div>}
  </>;
}

function Users({ onItem }: { onItem: (id: number) => void }) {
  const [draft, setDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [id, setId] = useState<number | null>(null);
  const detail = useRemote(() => api.admin.user(id!), id);
  const [message, setMessage] = useState("");
  const selected = detail.data;
  return <>
    {id === null ? <>
      <form className="mb-4 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); setKeyword(draft.trim()); }}>
        <input className={field} aria-label="Username or nickname" placeholder="Username or nickname" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <button className={action}>Search users</button>
      </form>
      <PagedResults key={keyword} load={(page) => api.admin.users(page, keyword)} empty="No matching users." render={(user) =>
        <article className={card} key={user.id}><h2 className="font-bold">{user.nickname} · @{user.username}</h2>
          <p className="my-2 text-sm">{user.role} · {user.status} · {user.penaltyCount ?? 0} penalties</p>
          <button className={link} onClick={() => { setId(user.id); setMessage(""); }}>View user #{user.id}</button>
        </article>} />
    </> : <>
      <button className={`${link} mb-3`} onClick={() => setId(null)}>← All users</button>
      <RequestState loading={detail.loading} error={detail.error} retry={detail.reload} />
      {message && <p className="mb-3 text-sm text-[#19734f]" role="status">{message}</p>}
      {selected && <div className="grid gap-3">
        <section className={card}>
          <h2 className="font-bold">{selected.user.nickname} · @{selected.user.username}</h2>
          <p className="text-sm">{selected.user.role} · {selected.user.status} · {selected.user.email || "No email"}</p>
          {selected.user.restrictedUntil && <p className="text-sm">Restricted until {new Date(selected.user.restrictedUntil).toLocaleString()}</p>}
          {selected.user.role === "USER" && !selected.user.activePenaltyId && selected.user.status === "ACTIVE" &&
            <ReasonForm label="Ban user for 72 hours" maxLength={255} submit={(reason, key) => api.admin.ban(selected.user.id, reason, key)}
              onSuccess={() => { setMessage("User restriction applied."); detail.reload(); }} />}
        </section>
        <section className={card}><h2 className="mb-2 font-bold">Items for sale</h2>
          {selected.itemsInSale?.length ? selected.itemsInSale.map((item) => <button className={`${link} block`} key={item.id} onClick={() => onItem(item.id)}>{item.title}</button>) : <p className="text-sm">No active items.</p>}
        </section>
        <h2 className="font-bold">User penalties</h2>
        <PagedResults key={selected.user.id} load={(page) => api.admin.userPenalties(selected.user.id, page)} empty="No penalties for this user." render={(penalty) =>
          <article className={card} key={penalty.id}><PenaltyDetails penalty={penalty} /></article>} />
        {selected.reports?.length > 0 && <section className={card}><h2 className="font-bold">Related reports</h2>
          {selected.reports.map((report) => <p className="text-sm" key={report.id}>#{report.id} · {report.itemTitle} · {report.status}</p>)}
        </section>}
        {selected.appeals?.length > 0 && <section className={`${card} space-y-3`}><h2 className="font-bold">Related appeals</h2>
          {selected.appeals.map((appeal) => <AppealDetails key={appeal.id} appeal={appeal} />)}
        </section>}
      </div>}
    </>}
  </>;
}

function Products({ initialId }: { initialId: number | null }) {
  const [draft, setDraft] = useState(initialId?.toString() ?? "");
  const [id, setId] = useState(initialId);
  const [restoreTo, setRestoreTo] = useState<"IN_SALE" | "OFF_SHELF">("IN_SALE");
  const [message, setMessage] = useState("");
  const detail = useRemote(() => api.items.detail(id!), id);
  const item = detail.data;
  return <>
    <form className="mb-4 flex gap-2" onSubmit={(event) => {
      event.preventDefault(); setMessage("");
      if (id === Number(draft)) detail.reload(); else setId(Number(draft));
    }}>
      <input required min={1} type="number" className={field} aria-label="Item ID" placeholder="Item ID" value={draft} onChange={(event) => setDraft(event.target.value)} />
      <button className={action}>Find item</button>
    </form>
    <RequestState loading={detail.loading} error={detail.error} retry={detail.reload} />
    {message && <p className="mb-3 text-sm text-[#19734f]" role="status">{message}</p>}
    {item && <section className={card}>
      <h2 className="font-bold">{item.title} · #{item.id}</h2>
      <p className="my-2 text-sm">{item.status} · {item.seller.nickname}</p>
      {item.bannedReason && <p className="text-sm">{item.bannedReason}</p>}
      {item.status === "BANNED" ? <>
        <label className="grid gap-1 text-sm">Restore to<select className={field} value={restoreTo} onChange={(event) => setRestoreTo(event.target.value as typeof restoreTo)}>
          <option value="IN_SALE">In sale</option><option value="OFF_SHELF">Off shelf</option>
        </select></label>
        <ReasonForm key={`${item.id}:${restoreTo}`} label="Restore item" maxLength={255}
          submit={(reason, key) => api.admin.restore(item.id, reason, restoreTo, key)}
          onSuccess={() => { setMessage("Item restored."); detail.reload(); }} />
      </> : item.status !== "SOLD" && <ReasonForm key={item.id} label="Take down item" maxLength={255}
        submit={async (reason, key) => {
          const result = await api.admin.takedown(item.id, reason, key);
          setMessage(`Item taken down. Orders cancelled: ${result.affectedOrders}. Exchanges voided: ${result.voidedSwapProposals}.`);
        }} onSuccess={detail.reload} />}
    </section>}
  </>;
}

function Reports({ onItem }: { onItem: (id: number) => void }) {
  const [status, setStatus] = useState<api.ReportDto["status"]>("PENDING");
  const [selected, setSelected] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const detail = useRemote(() => api.reports.detail(selected!), selected);

  return <>
    <label className="mb-4 grid w-fit gap-1 text-sm">Report status
      <select className={field} value={status} onChange={(event) => {
        setStatus(event.target.value as api.ReportDto["status"]);
        setSelected(null);
      }}>
        <option value="PENDING">Pending</option>
        <option value="HANDLED">Handled</option>
        <option value="DISMISSED">Dismissed</option>
      </select>
    </label>
    <PagedResults key={status} load={(page) => api.admin.reports(page, status)} revision={revision} empty="No reports with this status." render={(report) =>
      <article key={report.id} className={card}>
        <h2 className="font-bold">{report.itemTitle} · {report.status}</h2>
        <p className="my-2 text-sm">{api.reportReasons[report.reason]}{report.reporter && ` · ${report.reporter.nickname}`}</p>
        <div className="flex flex-wrap gap-3">
          <button className={link} aria-expanded={selected === report.id} onClick={() => setSelected(selected === report.id ? null : report.id)}>View report #{report.id}</button>
          <button className={link} onClick={() => onItem(report.itemId)}>Open item #{report.itemId}</button>
        </div>
        {selected === report.id && <>
          <RequestState loading={detail.loading} error={detail.error} retry={detail.reload} />
          {detail.data && <ReportDetails report={detail.data} />}
        </>}
        {report.status === "PENDING" && <DecisionForm label="Handle report" positive="Accept report" negative="Dismiss report" maxLength={255}
          onSuccess={() => { setSelected(null); setRevision((value) => value + 1); }}
          submit={(approved, note, key) => api.admin.handleReport(report.id, approved ? "HANDLED" : "DISMISSED", note, key)} />}
      </article>} />
  </>;
}

function Appeals() {
  const [revision, setRevision] = useState(0);
  return <PagedResults load={(page) => api.admin.appeals(page)} revision={revision} empty="No appeals." render={(appeal) =>
    <article key={appeal.id} className={card}>
      {appeal.appellant && <p className="mb-2 text-sm">{appeal.appellant.nickname}</p>}
      <AppealDetails appeal={appeal} />
      {appeal.status === "SUBMITTED" && <DecisionForm label="Resolve appeal" positive="Approve appeal" negative="Reject appeal" maxLength={1000}
        onSuccess={() => setRevision((value) => value + 1)} submit={(approved, note, key) => api.admin.resolveAppeal(appeal.id, approved ? "APPROVED" : "REJECTED", note, key)} />}
    </article>} />;
}

function DecisionForm({ label, positive, negative, maxLength, submit, onSuccess }: {
  label: string; positive: string; negative: string; maxLength: number;
  submit: (approved: boolean, note: string, key: string) => Promise<unknown>; onSuccess: () => void;
}) {
  const [decision, setDecision] = useState("positive");
  return <div className="mt-3">
    <label className="grid gap-1 text-sm">Decision
      <select className={field} value={decision} onChange={(event) => setDecision(event.target.value)}>
        <option value="positive">{positive}</option><option value="negative">{negative}</option>
      </select>
    </label>
    <ReasonForm key={decision} label={label} maxLength={maxLength} onSuccess={onSuccess}
      submit={(note, key) => submit(decision === "positive", note, key)} />
  </div>;
}

function Penalties() {
  const [revision, setRevision] = useState(0);
  return <PagedResults load={(page) => api.admin.penalties(page)} revision={revision} empty="No penalties." render={(penalty) =>
    <article key={penalty.id} className={card}>
      {penalty.targetUser && <p className="mb-2 text-sm">{penalty.targetUser.nickname}</p>}
      <PenaltyDetails penalty={penalty} />
      {(penalty.status === "ACTIVE" || penalty.status === "APPEALING") &&
        <ReasonForm label="Lift penalty" maxLength={255} submit={(reason, key) => api.admin.lift(penalty.id, reason, key)}
          onSuccess={() => setRevision((value) => value + 1)} />}
    </article>} />;
}

function Audit() {
  return <PagedResults load={api.admin.audit} empty="No audit entries." render={(entry) =>
    <article key={entry.id} className={card}>
      <h2 className="font-bold">{entry.action} · {entry.targetType} {entry.targetId ?? ""}</h2>
      <p className="my-2 text-sm">{entry.actorNickname ?? "System"} · {new Date(entry.createdAt).toLocaleString()}</p>
      {entry.reason && <p className="text-sm">{entry.reason}</p>}
      <details className="mt-3 text-sm"><summary className={link}>View changes</summary>
        <dl className="grid gap-3 sm:grid-cols-2">{([["Before", entry.beforeState], ["After", entry.afterState]] as const).map(([label, value]) =>
          <div className="min-w-0" key={label}><dt className="font-semibold">{label}</dt><dd><pre className="whitespace-pre-wrap break-words">{value ? JSON.stringify(value, null, 2) : "—"}</pre></dd></div>)}</dl>
      </details>
    </article>} />;
}
