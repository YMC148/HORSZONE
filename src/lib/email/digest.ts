export type DigestItem = { kind: string; title: string; body: string; url: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function isListing(kind: string): boolean {
  return kind === "rdv.new" || kind === "job.new";
}

/** One e-mail per user: subject from the first item, list of all pending items. */
export function buildDigest(items: DigestItem[], site: string): { subject: string; html: string; text: string } {
  const listings = items.filter((i) => isListing(i.kind)).length;
  const subject =
    items.length === 1
      ? items[0].title
      : listings === items.length
        ? `${listings} nouvelles annonces dans tes départements`
        : `${items.length} nouveautés sur Hors Zone`;
  const link = (u: string) => `${site}${u.startsWith("/") ? u : `/${u}`}`;
  const rows = items
    .map(
      (i) => `<tr><td style="padding:12px 0;border-bottom:1px solid #2a2f2c">
<a href="${esc(link(i.url))}" style="color:#34c26a;font-weight:700;text-decoration:none;font-size:16px">${esc(i.title)}</a>
${i.body ? `<div style="color:#b9c0bb;font-size:14px;margin-top:4px">${esc(i.body)}</div>` : ""}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#0f1211;font-family:Arial,sans-serif;color:#f2f4f3">
<div style="max-width:560px;margin:0 auto;padding:24px">
<p style="font-size:20px;font-weight:800;margin:0 0 16px">HORS <span style="color:#34c26a">ZONE</span></p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table>
<p style="margin:24px 0"><a href="${esc(link(listings ? "/rdv" : "/notifications"))}" style="background:#34c26a;color:#0f1211;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none">Ouvrir Hors Zone</a></p>
<p style="color:#8a918c;font-size:12px">Premier arrivé, premier servi : les annonces partent vite.<br>
Pour ne plus recevoir les nouvelles annonces par e-mail : <a href="${esc(link("/compte"))}" style="color:#8a918c">Mon compte → Notifications</a>.</p>
</div></body></html>`;
  const text = `${items.map((i) => `• ${i.title}${i.body ? ` — ${i.body}` : ""}\n  ${link(i.url)}`).join("\n")}\n\nOuvrir Hors Zone : ${link("/rdv")}`;
  return { subject, html, text };
}
