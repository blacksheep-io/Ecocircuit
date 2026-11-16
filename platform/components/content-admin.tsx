"use client";

import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { BookOpen, Pencil, Plus, RefreshCw, Tags } from "lucide-react";
import type { Article } from "../content/articles";
import type { ManagedArticle, WasteCategory as Category } from "../lib/contracts";
import { api, json } from "./api-client";
import { Badge, Empty, FormField, Loading, Modal, Notice, PanelHeading, SubmitButton, dateLabel } from "./ui";

type ArticleDraft = {
  id: string | null;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  readMinutes: string;
  paragraphs: string;
  sourceLines: string;
  published: boolean;
};
type CategoryDraft = { originalId: string | null; id: string; name: string; enabled: boolean };
type ContentTab = "education" | "categories";

const tabs: { id: ContentTab; label: string }[] = [
  { id: "education", label: "Education" },
  { id: "categories", label: "Device categories" },
];

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function sourcesFromLines(text: string): Article["sources"] {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Add at least one source as Label | https://example.com/page.");
  if (lines.length > 8) throw new Error("Use no more than eight sources for one article.");
  return lines.map((line, index) => {
    const separator = line.indexOf("|");
    if (separator < 1) throw new Error(`Source ${index + 1} needs a label and URL separated by |.`);
    const label = line.slice(0, separator).trim();
    const url = line.slice(separator + 1).trim();
    let parsed: URL;
    try { parsed = new URL(url); }
    catch { throw new Error(`Source ${index + 1} needs a complete HTTPS URL.`); }
    if (label.length < 2 || label.length > 160) throw new Error(`Source ${index + 1} needs a label between 2 and 160 characters.`);
    if (url.length > 2048 || parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(`Source ${index + 1} needs an HTTPS URL without embedded credentials.`);
    return { label, url };
  });
}

export function ContentAdmin({ onNotify, onChanged }: {
  onNotify: (message: string, error?: boolean) => void;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<ContentTab>("education");
  const [articles, setArticles] = useState<ManagedArticle[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [articleDraft, setArticleDraft] = useState<ArticleDraft | null>(null);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api<ManagedArticle[]>("/admin/articles"), api<Category[]>("/categories")])
      .then(([nextArticles, nextCategories]) => {
        if (active) { setArticles(nextArticles); setCategories(nextCategories); }
      })
      .catch(error => {
        if (active) setLoadError(messageOf(error, "Content could not be loaded. Please try again."));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function refresh() {
    setLoadError("");
    const [nextArticles, nextCategories] = await Promise.all([
      api<ManagedArticle[]>("/admin/articles"),
      api<Category[]>("/categories"),
    ]);
    setArticles(nextArticles);
    setCategories(nextCategories);
  }

  async function retry() {
    setLoading(true);
    try { await refresh(); }
    catch (error) { setLoadError(messageOf(error, "Content could not be loaded. Please try again.")); }
    finally { setLoading(false); }
  }

  async function refreshAfterSave() {
    onChanged();
    try { await refresh(); }
    catch (error) { setLoadError(messageOf(error, "Your change was saved, but the list could not be refreshed.")); }
  }

  function editArticle(article?: ManagedArticle) {
    setFormError("");
    setArticleDraft(article ? {
      id: article.id,
      slug: article.slug,
      title: article.title,
      category: article.category,
      excerpt: article.excerpt,
      readMinutes: String(article.readMinutes),
      paragraphs: article.body.join("\n\n"),
      sourceLines: article.sources.map(source => `${source.label} | ${source.url}`).join("\n"),
      published: article.published,
    } : {
      id: null, slug: "", title: "", category: "", excerpt: "", readMinutes: "3", paragraphs: "", sourceLines: "", published: false,
    });
  }

  function editCategory(category?: Category) {
    setFormError("");
    setCategoryDraft(category ? { originalId: category.id, ...category } : { originalId: null, id: "", name: "", enabled: true });
  }

  async function saveArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!articleDraft || saving) return;
    setFormError("");
    setSaving(true);
    try {
      const body = articleDraft.paragraphs.split(/\r?\n\s*\r?\n/).map(paragraph => paragraph.trim()).filter(Boolean);
      if (!body.length) throw new Error("Add at least one article paragraph.");
      if (body.length > 50 || body.some(paragraph => paragraph.length > 4000)) throw new Error("Use up to 50 paragraphs, each no longer than 4,000 characters.");
      if (body.join("").length > 40000) throw new Error("Keep the article body within 40,000 characters.");
      const payload = {
        slug: articleDraft.slug.trim(),
        title: articleDraft.title.trim(),
        category: articleDraft.category.trim(),
        excerpt: articleDraft.excerpt.trim(),
        readMinutes: Number(articleDraft.readMinutes),
        body,
        sources: sourcesFromLines(articleDraft.sourceLines),
        published: articleDraft.published,
      };
      const existing = articleDraft.id !== null;
      await api(existing ? `/admin/articles/${encodeURIComponent(articleDraft.id!)}` : "/admin/articles", json(existing ? "PATCH" : "POST", payload));
      setArticleDraft(null);
      onNotify(payload.published ? "Article saved and published to the learning hub." : "Article saved as an administrator-only draft.");
      await refreshAfterSave();
    } catch (error) {
      const message = messageOf(error, "The article could not be saved.");
      setFormError(message);
      onNotify(message, true);
    } finally { setSaving(false); }
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!categoryDraft || saving) return;
    setFormError("");
    setSaving(true);
    try {
      const existing = categoryDraft.originalId !== null;
      const payload = { id: categoryDraft.id.trim(), name: categoryDraft.name.trim(), enabled: categoryDraft.enabled };
      await api(existing ? `/admin/categories/${encodeURIComponent(categoryDraft.originalId!)}` : "/admin/categories", json(existing ? "PATCH" : "POST", payload));
      setCategoryDraft(null);
      onNotify(existing ? "Device category updated. Existing records are preserved." : "Device category created.");
      await refreshAfterSave();
    } catch (error) {
      const message = messageOf(error, "The category could not be saved.");
      setFormError(message);
      onNotify(message, true);
    } finally { setSaving(false); }
  }

  async function toggleCategory(category: Category) {
    if (saving) return;
    setSaving(true);
    setLoadError("");
    try {
      await api(`/admin/categories/${encodeURIComponent(category.id)}`, json("PATCH", { name: category.name, enabled: !category.enabled }));
      onNotify(category.enabled ? "Category disabled for new requests. Historical records are preserved." : "Category enabled for new requests.");
      await refreshAfterSave();
    } catch (error) {
      const message = messageOf(error, "The category could not be changed.");
      setLoadError(message);
      onNotify(message, true);
    } finally { setSaving(false); }
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    setTab(tabs[next].id);
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=tab]");
    buttons?.[next]?.focus();
  }

  return <div className="content-admin">
    <div className="tabs admin-tabs" role="tablist" aria-label="Content management">
      {tabs.map((item, index) => <button key={item.id} id={`content-tab-${item.id}`} type="button" role="tab" aria-selected={tab === item.id} aria-controls={`content-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} className={tab === item.id ? "active" : ""} onClick={() => setTab(item.id)} onKeyDown={event => moveTab(event, index)}>
        {item.id === "education" ? <BookOpen size={15} /> : <Tags size={15} />}{item.label}<span>{item.id === "education" ? articles.length : categories.length}</span>
      </button>)}
    </div>
    {loadError && <Notice error>{loadError} <button className="text-link" type="button" disabled={loading || saving} onClick={() => void retry()}><RefreshCw size={14} />Try again</button></Notice>}
    {loading ? <Loading label="Loading content" /> : <div role="tabpanel" id={`content-panel-${tab}`} aria-labelledby={`content-tab-${tab}`}>
      {tab === "education" ? <>
        <PanelHeading title="Useful guidance, carefully sourced." subtitle="Published articles appear in the learning hub. Drafts are visible only to administrators." action={<button className="button button-primary" type="button" disabled={saving} onClick={() => editArticle()}><Plus size={16} />Add article</button>} />
        {articles.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Article</th><th>Category</th><th>Visibility</th><th>Updated</th><th>Manage</th></tr></thead><tbody>
          {articles.map(article => <tr key={article.id}><td><strong>{article.title}</strong><small>{article.slug}</small></td><td>{article.category}<small>{article.readMinutes} min read</small></td><td><Badge status={article.published ? "published" : "draft"} /></td><td>{dateLabel(article.updatedAt)}</td><td><button className="button button-outline" type="button" disabled={saving} onClick={() => editArticle(article)} aria-label={`Edit article: ${article.title}`}><Pencil size={15} />Edit</button></td></tr>)}
        </tbody></table></div> : <Empty icon={<BookOpen size={29} />} title="Make responsible choices easier." description="Add a sourced guide, save it as a draft, and publish it when it is ready." />}
      </> : <>
        <PanelHeading title="Device categories" subtitle="Keep device choices useful. Disabling a category prevents new requests while preserving historical records." action={<button className="button button-primary" type="button" disabled={saving} onClick={() => editCategory()}><Plus size={16} />Add category</button>} />
        {categories.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Category</th><th>Identifier</th><th>Availability</th><th>Manage</th></tr></thead><tbody>
          {categories.map(category => <tr key={category.id}><td><strong>{category.name}</strong></td><td><code>{category.id}</code></td><td><Badge status={category.enabled ? "enabled" : "disabled"} /></td><td><div className="field-row"><button className="button button-outline" type="button" disabled={saving} onClick={() => editCategory(category)} aria-label={`Edit category: ${category.name}`}><Pencil size={15} />Edit</button><button className="button button-quiet" type="button" disabled={saving} onClick={() => void toggleCategory(category)} aria-label={`${category.enabled ? "Disable" : "Enable"} category: ${category.name}`}>{category.enabled ? "Disable" : "Enable"}</button></div></td></tr>)}
        </tbody></table></div> : <Empty icon={<Tags size={29} />} title="Define the next device category." description="Category identifiers stay stable so existing requests remain understandable." />}
      </>}
    </div>}

    {categoryDraft && <Modal busy={saving} title={categoryDraft.originalId ? "Edit device category" : "Add device category"} description="Use a clear label and a stable identifier. Existing requests keep their category." onClose={() => { if (!saving) { setCategoryDraft(null); setFormError(""); } }}>
      <form className="form-grid" onSubmit={saveCategory} aria-busy={saving}>
        <FormField label="Category name" required><input required minLength={2} maxLength={100} disabled={saving} value={categoryDraft.name} onChange={event => setCategoryDraft({ ...categoryDraft, name: event.target.value })} placeholder="For example, Audio equipment" /></FormField>
        <FormField label="Identifier" required hint={categoryDraft.originalId ? "Identifiers cannot change after creation." : "Start with a lowercase letter; join words with hyphens, such as audio-equipment."}><input required pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" maxLength={64} readOnly={categoryDraft.originalId !== null} disabled={saving} value={categoryDraft.id} onChange={event => setCategoryDraft({ ...categoryDraft, id: event.target.value })} placeholder="audio-equipment" autoCapitalize="none" spellCheck={false} /></FormField>
        <label className="check-field"><input type="checkbox" disabled={saving} checked={categoryDraft.enabled} onChange={event => setCategoryDraft({ ...categoryDraft, enabled: event.target.checked })} /><span>Available for new submissions and facility applications</span></label>
        <Notice>Disabling a category preserves earlier submissions and assignments. It changes the choices offered for new records.</Notice>
        {formError && <Notice error>{formError}</Notice>}
        <div className="form-actions"><button className="button button-outline" type="button" disabled={saving} onClick={() => setCategoryDraft(null)}>Cancel</button><SubmitButton busy={saving}>Save category</SubmitButton></div>
      </form>
    </Modal>}

    {articleDraft && <Modal busy={saving} title={articleDraft.id ? "Edit educational article" : "Add educational article"} description="Write practical guidance, include its sources, and choose when it becomes public." wide onClose={() => { if (!saving) { setArticleDraft(null); setFormError(""); } }}>
      <form className="form-grid" onSubmit={saveArticle} aria-busy={saving}>
        <FormField label="Title" required><input required minLength={3} maxLength={200} disabled={saving} value={articleDraft.title} onChange={event => setArticleDraft({ ...articleDraft, title: event.target.value })} /></FormField>
        <div className="field-row"><FormField label="Article identifier" required hint={articleDraft.id ? "The identifier cannot change after creation." : "Start with a lowercase letter; join words with hyphens."}><input required pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" maxLength={100} readOnly={articleDraft.id !== null} disabled={saving} value={articleDraft.slug} onChange={event => setArticleDraft({ ...articleDraft, slug: event.target.value })} placeholder="prepare-your-device" autoCapitalize="none" spellCheck={false} /></FormField><FormField label="Article category" required><input required minLength={2} maxLength={80} disabled={saving} value={articleDraft.category} onChange={event => setArticleDraft({ ...articleDraft, category: event.target.value })} placeholder="For example, Reuse & repair" /></FormField></div>
        <FormField label="Short introduction" required hint="A brief description shown on the article card."><textarea required minLength={10} maxLength={500} rows={2} disabled={saving} value={articleDraft.excerpt} onChange={event => setArticleDraft({ ...articleDraft, excerpt: event.target.value })} /></FormField>
        <FormField label="Reading time (minutes)" required><input required type="number" min={1} max={60} step={1} disabled={saving} value={articleDraft.readMinutes} onChange={event => setArticleDraft({ ...articleDraft, readMinutes: event.target.value })} /></FormField>
        <FormField label="Article paragraphs" required hint="Separate paragraphs with a blank line. Up to 50 paragraphs, 4,000 characters each and 40,000 in total. Text is displayed without embedded HTML."><textarea required rows={10} maxLength={40100} disabled={saving} value={articleDraft.paragraphs} onChange={event => setArticleDraft({ ...articleDraft, paragraphs: event.target.value })} /></FormField>
        <FormField label="Sources" required hint="One source per line: source label | https://example.com/page"><textarea required rows={4} maxLength={10000} disabled={saving} value={articleDraft.sourceLines} onChange={event => setArticleDraft({ ...articleDraft, sourceLines: event.target.value })} placeholder="Source organization — Guidance title | https://example.com/guidance" spellCheck={false} /></FormField>
        <label className="check-field"><input type="checkbox" disabled={saving} checked={articleDraft.published} onChange={event => setArticleDraft({ ...articleDraft, published: event.target.checked })} /><span>Publish this article in the learning hub</span></label>
        {!articleDraft.published && <Notice>This article will be saved as a draft. Only administrators can read it until it is published.</Notice>}
        {formError && <Notice error>{formError}</Notice>}
        <div className="form-actions"><button className="button button-outline" type="button" disabled={saving} onClick={() => setArticleDraft(null)}>Cancel</button><SubmitButton busy={saving}>{articleDraft.published ? "Save and publish" : "Save draft"}</SubmitButton></div>
      </form>
    </Modal>}
  </div>;
}
