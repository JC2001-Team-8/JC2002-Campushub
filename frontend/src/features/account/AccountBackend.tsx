import { useState, type FormEvent, type ReactNode } from "react";
import * as api from "../../api";
import { action, BackendPage, card, errorMessage, field, formatCny, link, PagedResults, RequestState, useRemote } from "../../components/backendViews";

function SettingsForm({ title, children, submit }: { title: string; children: ReactNode; submit: (data: FormData) => Promise<string> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setMessage("");
    try { setMessage(await submit(new FormData(event.currentTarget))); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <form className={`${card} grid gap-3`} onSubmit={save}>
    <h2 className="font-bold">{title}</h2>
    {children}
    <RequestState loading={false} error={error} />
    {message && <p role="status" className="text-sm text-[#19734f]">{message}</p>}
    <button className={`${action} justify-self-start`} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
  </form>;
}

export function AccountBackend({ nickname, avatarUrl, restricted, zones, selectedZones, onSaved, onBack }: {
  nickname: string; avatarUrl?: string | null; restricted: boolean; zones: api.TradeZone[]; selectedZones: number[];
  onSaved: (user: api.CurrentUser) => void; onBack: () => void;
}) {
  const preferences = useRemote(api.user.notificationSettings, "preferences");
  const [avatarRevision, setAvatarRevision] = useState(0);
  const [passwordRevision, setPasswordRevision] = useState(0);

  return <BackendPage title="Account Settings" onBack={onBack}>
    <div className="grid gap-4">
      {restricted ? <RequestState loading={false} error="Profile editing is unavailable while your account is restricted." /> :
        <SettingsForm title="Profile" submit={async (data) => {
          const nickname = String(data.get("nickname")).trim();
          const avatar = data.get("avatar");
          if (!nickname) throw new Error("Enter a nickname.");
          let nextAvatar = data.has("removeAvatar") ? null : avatarUrl ?? null;
          if (avatar instanceof File && avatar.size > 0) {
            if (data.has("removeAvatar")) throw new Error("Choose a new avatar or remove the existing one.");
            if (!["image/jpeg", "image/png", "image/webp"].includes(avatar.type) || avatar.size > 5 * 1024 * 1024) {
              throw new Error("Choose a JPG, PNG, or WebP file up to 5 MB.");
            }
            nextAvatar = (await api.items.uploadImage(avatar, "AVATAR")).imageUrl;
          }
          onSaved(await api.user.updateProfile({ nickname, avatarUrl: nextAvatar }));
          setAvatarRevision((value) => value + 1);
          return "Profile saved.";
        }}>
          <label className="grid gap-1 text-sm">Nickname<input className={field} name="nickname" maxLength={20} defaultValue={nickname} required /></label>
          <div className="grid gap-3" key={avatarRevision}>
            {avatarUrl && <img className="h-12 w-12 rounded-full object-cover" src={avatarUrl} alt="Current avatar" />}
            <label className="grid gap-1 text-sm">Avatar<input className={field} type="file" name="avatar" accept="image/jpeg,image/png,image/webp" /></label>
            {avatarUrl && <label className="flex items-center gap-2 text-sm"><input name="removeAvatar" type="checkbox" /> Remove current avatar</label>}
          </div>
        </SettingsForm>}
      <SettingsForm title="Preferred Trading Areas" submit={async (data) => {
        const ids = data.getAll("zone").map(Number);
        if (ids.length < 1 || ids.length > 5) throw new Error("Choose between one and five trading areas.");
        onSaved(await api.user.setTradeZones(ids));
        return "Trading areas saved.";
      }}>
        <fieldset className="grid gap-2 sm:grid-cols-2" key={selectedZones.join(",")}>
          <legend className="mb-2 text-sm">Choose one to five areas.</legend>
          {zones.map((zone) => <label className="flex items-center gap-2 text-sm" key={zone.id}>
            <input type="checkbox" name="zone" value={zone.id} defaultChecked={selectedZones.includes(zone.id)} /> {zone.name}
          </label>)}
        </fieldset>
      </SettingsForm>
      <SettingsForm title="Change Password" submit={async (data) => {
        if (data.get("newPassword") !== data.get("confirmation")) throw new Error("The new passwords do not match.");
        await api.auth.changePassword(String(data.get("oldPassword")), String(data.get("newPassword")));
        setPasswordRevision((value) => value + 1);
        return "Password changed.";
      }}>
        <div className="grid gap-3" key={passwordRevision}>
          <label className="grid gap-1 text-sm">Current password<input type="password" name="oldPassword" autoComplete="current-password" className={field} maxLength={64} required /></label>
          <label className="grid gap-1 text-sm">New password<input type="password" name="newPassword" autoComplete="new-password" className={field} minLength={8} maxLength={64} required /></label>
          <label className="grid gap-1 text-sm">Confirm new password<input type="password" name="confirmation" autoComplete="new-password" className={field} minLength={8} maxLength={64} required /></label>
        </div>
      </SettingsForm>
      <RequestState loading={preferences.loading} error={preferences.error} retry={preferences.reload} />
      {preferences.data && <NotificationPreferences initial={preferences.data.inAppEnabled} />}
    </div>
  </BackendPage>;
}

function NotificationPreferences({ initial }: { initial: boolean }) {
  const [inApp, setInApp] = useState(initial);
  return <SettingsForm title="Notification Preferences" submit={async () => {
    const saved = await api.user.updateNotificationSettings(inApp);
    setInApp(saved.inAppEnabled);
    return "Notification preferences saved.";
  }}>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={inApp} onChange={(event) => setInApp(event.target.checked)} /> In-app notifications</label>
    <label className="flex items-center gap-2 text-sm text-[#68768b]"><input type="checkbox" disabled /> Email delivery is unavailable</label>
  </SettingsForm>;
}

export function PublicSeller({ sellerId, onBack, onItem }: { sellerId: number; onBack: () => void; onItem: (id: number) => void }) {
  const seller = useRemote(() => api.user.publicProfile(sellerId), sellerId);
  return <BackendPage title={seller.data?.nickname ?? "Seller Profile"} onBack={onBack}>
    <RequestState loading={seller.loading} error={seller.error} retry={seller.reload} />
    {seller.data && <>
      <section className={`${card} mb-4 flex items-center gap-4`}>
        {seller.data.avatarUrl && <img src={seller.data.avatarUrl} alt="" className="h-14 w-14 rounded-full object-cover" />}
        <div className="text-sm">
          <p>{seller.data.itemsInSaleCount ?? 0} items for sale</p>
          <p>{seller.data.ratingAverage ? `${seller.data.ratingAverage}/5 · ${seller.data.ratingCount ?? 0} ratings` : "No rating yet."}</p>
          {seller.data.createdAt && <p>Member since {new Date(seller.data.createdAt).toLocaleDateString()}</p>}
        </div>
      </section>
      <PagedResults load={(page) => api.items.list(page, 20, { sellerId })} empty="This seller has no items for sale." render={(item) =>
        <article className={card} key={item.id}><h2 className="font-semibold">{item.title}</h2>
          <p className="my-2 text-sm">{formatCny(item.estimatedPrice ?? 0)} · {item.tradeZoneName}</p>
          <button className={link} onClick={() => onItem(item.id)}>View item</button>
        </article>} />
    </>}
  </BackendPage>;
}

export function OccupationDetails({ itemId }: { itemId: number }) {
  const state = useRemote(() => api.items.occupation(itemId), itemId);
  return <section className={card}>
    <h2 className="mb-2 font-bold">Item Occupation</h2>
    <RequestState loading={state.loading} error={state.error} retry={state.reload} />
    {state.data && <p className="text-sm">{state.data.occupation
      ? `${state.data.itemStatus} · ${state.data.occupation.refType} #${state.data.occupation.refId} · ${new Date(state.data.occupation.occupiedAt).toLocaleString()}`
      : `${state.data.itemStatus} · No active occupation`}</p>}
  </section>;
}

export function BackendOrders({ onOpen, onBack }: { onOpen: (id: string) => void; onBack: () => void }) {
  const [role, setRole] = useState<"BUYER" | "SELLER">("BUYER");
  return <BackendPage title="My Orders" onBack={onBack}>
    <div className="mb-4 flex gap-3">
      <button className={role === "BUYER" ? action : link} onClick={() => setRole("BUYER")}>My Purchases</button>
      <button className={role === "SELLER" ? action : link} onClick={() => setRole("SELLER")}>Incoming Sales</button>
    </div>
    <PagedResults key={role} load={(page) => api.orders.list(page, 20, role)} empty="No orders here yet." render={(order) =>
      <article key={order.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          {order.coverImageUrl && <img src={order.coverImageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />}
          <div><h2 className="font-bold">{order.orderNo}</h2>
            <p className="text-sm">{order.status.replace(/_/g, " ")} · {order.itemCount} items · {order.counterparty.nickname}</p></div>
        </div>
        <p className="font-bold text-[#175cd3]">{formatCny(order.estimatedTotal)}</p>
        <button className={link} onClick={() => onOpen(String(order.id))}>Order details</button>
      </article>} />
  </BackendPage>;
}
