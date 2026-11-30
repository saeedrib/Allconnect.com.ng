(() => {
"use strict";

// Browser-safe Supabase project credentials (never put a service-role key here).
const SUPABASE_URL = "https://djnythtnrzppgxprwvyu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_IDe42Bp4DK6lqrkZcaXhpA_vdh2IA-t";

const $ = (id) => document.getElementById(id);
const STATES = ["Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo","Ekiti","Enugu","FCT","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara"];
let supabase = null;
let currentUser = null;
let submitting = false;
let activeDashboardTab = "overview";
let currentApplicationRecord = null;

function showView(name) {
  document.querySelectorAll(".view").forEach(v => { v.style.display = "none"; });
  const target = $(`${name}-view`);
  if (target) target.style.display = "block";
  document.body.classList.toggle("student-dashboard-active", name === "dashboard");
  if (name === "home") { loadMonetagInPage(); loadMonetagVignette(); }
  else if (name === "dashboard") { loadMonetagInPage(); }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function loadMonetagInPage() {
  if (window.__allconnectInPageLoaded) return;
  window.__allconnectInPageLoaded = true;
  const script = document.createElement("script");
  script.dataset.zone = "12152293";
  script.src = "https://nap5k.com/tag.min.js";
  script.async = true;
  (document.body || document.documentElement).appendChild(script);
}
function loadMonetagVignette() {
  if (window.__allconnectVignetteLoaded) return;
  window.__allconnectVignetteLoaded = true;
  const script = document.createElement("script");
  script.dataset.zone = "12373377";
  script.src = "https://n6wxm.com/vignette.min.js";
  script.async = true;
  (document.head || document.documentElement).appendChild(script);
}
function showMessage(id, text, kind = "error") {
  const el = $(id); if (!el) return;
  el.textContent = text; el.className = `msg show ${kind}`;
}
function clearMessage(id) {
  const el = $(id); if (el) { el.textContent = ""; el.className = "msg"; }
}
function setNavigation() {
  $("nav-login").style.display = currentUser ? "none" : "inline-block";
  $("nav-register").style.display = currentUser ? "none" : "inline-block";
  $("nav-logout").style.display = currentUser ? "inline-block" : "none";
}
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function statusText(value) {
  const status = String(value || "pending");
  if (status === "declined" || status === "rejected") return "Rejected";
  return status.replaceAll("_", " ");
}

function applyStudentStatusTheme(status) {
  let key = String(status || "pending").toLowerCase().replaceAll(" ", "_");
  if (key === "declined") key = "rejected";
  const allowed = ["pending","under_review","approved","rejected"];
  const theme = allowed.includes(key) ? key : "pending";
  const statusCard = $("stat-status")?.closest(".stat-card");
  const badge = $("status-badge");
  [statusCard, badge].forEach(el => {
    if (!el) return;
    el.classList.remove("status-pending","status-under-review","status-approved","status-rejected");
    el.classList.add("status-" + theme.replaceAll("_","-"));
  });
  if (badge) badge.textContent = statusText(theme);
  if ($("stat-status")) $("stat-status").textContent = statusText(theme);
}
function updateApplicationProgress(application, receipt, request) {
  const states = [Boolean(application?.id),Boolean(receipt),Boolean(application?.status === "under_review" || receipt?.status === "pending" || receipt?.status === "verified"),request?.status === "paid"];
  const current = states.lastIndexOf(true);
  document.querySelectorAll("#dashboard-view [data-progress-step]").forEach(node => {
    const n = Number(node.dataset.progressStep) - 1;
    node.classList.toggle("is-complete", states[n] && n < current);
    node.classList.toggle("is-current", states[n] && n === current);
  });
}


async function saveProfile(user, fullName) {
  const name = (fullName || user?.user_metadata?.full_name || "").trim();
  if (!user || !name) return;
  // Existing project schema: profiles(id uuid, full_name text).
  const { error } = await supabase.from("profiles").upsert(
    { id: user.id, full_name: name }, { onConflict: "id" }
  );
  if (error) console.warn("Profile save warning:", error.message);
}

function mountAdminDashboard() {
  if ($("admin-view")) return;
  const template = $("admin-dashboard-template");
  if (!template) throw new Error("Admin dashboard template is unavailable.");
  $("main-content").appendChild(template.content.cloneNode(true));
  bindAdminControls();
}
function bindAdminControls() {
  const view = $("admin-view");
  if (!view || view.dataset.bound === "yes") return;
  view.dataset.bound = "yes";
  $("admin-logout").addEventListener("click", logout);
  $("admin-refresh").addEventListener("click", loadAdminDashboard);
  const pageConfig = [
    ["applications","Applications","Only application assessment statuses are changed.","applications","admin-applications"],
    ["bank","Bank Details","Only bank verification statuses are changed.","bank","admin-bank-verifications"],
    ["nin","NIN Verification","Only NIN verification statuses are changed.","nin","admin-nin-verifications"],
    ["documents","Documents","Only uploaded supporting-document statuses are changed.","documents","admin-documents"],
    ["receipts","Tuition Receipts","Only tuition-receipt statuses are changed.","receipts","admin-receipts"]
  ];
  pageConfig.forEach(([key,title,description,kind,boxId]) => {
    const panel = view.querySelector('[data-admin-page="'+key+'"]');
    const target = panel?.querySelector("#"+boxId);
    if (!panel || !target) return;
    const toolbar = document.createElement("div");
    toolbar.className = "admin-page-toolbar";
    toolbar.innerHTML = '<div><strong>'+title+' — Quick actions</strong><small>'+description+' Bulk actions will not affect other sections.</small></div><div class="bulk-toolbar-buttons">'+
      '<button class="bulk-status-btn bulk-verified" data-admin-bulk="'+kind+'" data-status="verified" type="button">✓ Approve / Verify All</button>'+
      '<button class="bulk-status-btn bulk-under-review" data-admin-bulk="'+kind+'" data-status="under_review" type="button">◷ Under Review All</button>'+
      '<button class="bulk-status-btn bulk-rejected" data-admin-bulk="'+kind+'" data-status="rejected" type="button">✕ Reject All</button>'+
      '<button class="bulk-status-btn bulk-pending" data-admin-bulk="'+kind+'" data-status="pending" type="button">↺ Pending All</button></div>';
    panel.insertBefore(toolbar,target);
  });
  view.querySelectorAll("[data-admin-target]").forEach(button => button.addEventListener("click", () => setAdminPage(button.dataset.adminTarget)));
  view.querySelectorAll("[data-admin-bulk]").forEach(button => button.addEventListener("click", () => bulkUpdateAdminSection(button.dataset.adminBulk, button.dataset.status, button)));
  setAdminPage("applications");
}
function setAdminPage(page) {
  const allowed = ["applications","bank","nin","documents","receipts","disbursed"];
  if (!allowed.includes(page)) page = "applications";
  const view = $("admin-view");
  if (!view) return;
  view.querySelectorAll("[data-admin-page]").forEach(panel => {
    const active = panel.dataset.adminPage === page;
    panel.classList.toggle("admin-page-active", active);
    panel.setAttribute("aria-hidden", active ? "false" : "true");
  });
  view.querySelectorAll("[data-admin-target]").forEach(button => {
    const active = button.dataset.adminTarget === page;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  window.scrollTo({top:0,behavior:"smooth"});
}
async function bulkUpdateAdminSection(kind, status, button) {
  const config = {
    applications:{table:"loan_applications",field:"status",verified:"approved",label:"Applications"},
    bank:{table:"student_payout_details",field:"bank_verification_status",verified:"verified",label:"Bank details"},
    nin:{table:"student_payout_details",field:"nin_verification_status",verified:"verified",label:"NIN records"},
    documents:{table:"student_documents",field:"status",verified:"approved",label:"Documents"},
    receipts:{table:"student_receipts",field:"status",verified:"verified",label:"Tuition receipts"}
  }[kind];
  if (!config || !["verified","under_review","rejected","pending"].includes(status)) return;
  const label = status === "verified" ? "Verified / Approved" : status === "under_review" ? "Under Review" : status === "rejected" ? "Rejected" : "Pending";
  if (!window.confirm("Set ALL "+config.label+" to "+label+"? This overwrites existing statuses in this section only. Other sections will not change.")) return;
  button.disabled = true;
  const dbStatus = status === "verified" ? config.verified : status;
  let query = supabase.from(config.table).update({[config.field]:dbStatus});
  if (kind === "applications" || kind === "documents" || kind === "receipts") query = query.neq("id","00000000-0000-0000-0000-000000000000");
  else query = query.neq("user_id","00000000-0000-0000-0000-000000000000");
  const {error} = await query;
  button.disabled = false;
  if (error) { showMessage("admin-msg",config.label+" bulk update failed: "+error.message); return; }
  showMessage("admin-msg",config.label+" updated to "+label+". No other section was changed.","success");
  if (kind === "applications") await loadAdminDashboard();
  else if (kind === "bank") await loadAdminBankVerifications();
  else if (kind === "nin") await loadAdminNinVerifications();
  else {
    const {data: apps} = await supabase.from("loan_applications").select("*").order("submitted_at",{ascending:false});
    if (kind === "documents") await loadAdminDocumentReviews(apps || []);
    if (kind === "receipts") await loadAdminReceiptReviews(apps || []);
  }
}
async function routeSignedInUser() {
  if (!currentUser) { $("admin-view")?.remove(); showView("home"); return; }
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", currentUser.id).maybeSingle();
  if (error) {
    console.warn("Role lookup failed:", error.message);
    $("admin-view")?.remove(); showView("login");
    showMessage("login-msg", "We could not verify your account permissions. Please sign in again or contact support.");
    return;
  }
  if (data?.role === "admin") {
    mountAdminDashboard();
    $("admin-account-email").textContent = currentUser.email || "";
    showView("admin");
    await loadAdminDashboard();
  } else {
    $("admin-view")?.remove();
    openStudentDashboard();
  }
}
function openDashboard() { routeSignedInUser(); }
function openStudentDashboard() {
  if (!currentUser) { showView("login"); return; }
  if ($("account-email")) $("account-email").textContent = "";
  $("welcome-heading").textContent = currentUser.user_metadata?.full_name || "Welcome";
  activeDashboardTab = "overview";
  setDashboardTab("overview");
  // Keep the dashboard hidden until the required NIN and bank details are verified.
  $("application-form-panel").style.display = "none";
  $("details-page-heading").textContent = "Checking your saved details…";
  $("details-page-copy").textContent = "Please wait while we securely check your application profile.";
  showView("student-details");
  loadApplication();
}
async function loadAdminDashboard() {
  const box = $("admin-applications");
  box.innerHTML = '<div class="empty">Loading applications…</div>';
  const { data, error } = await supabase.from("loan_applications").select("*").order("submitted_at", { ascending: false });
  if (error) {
    box.innerHTML = "";
    showMessage("admin-msg", "Could not load applications: " + error.message);
    return;
  }
  const rows = data || [];
  $("admin-total").textContent = String(rows.length);
  $("admin-pending").textContent = String(rows.filter(x => !x.status || x.status === "pending").length);
  $("admin-verified").textContent = String(rows.filter(x => ["under_review","approved","rejected","declined"].includes(x.status)).length);
  if (!rows.length) box.innerHTML = '<div class="empty">No applications have been submitted yet.</div>';
  else {
    box.innerHTML = '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Student</th><th>Institution / Course</th><th>Matric No.</th><th>State</th><th>Tracking ID</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
      rows.map(row => {
        const p = row.personal_details || {};
        const id = escapeHTML(row.id);
        const status = String(row.status || "pending") === "declined" ? "rejected" : String(row.status || "pending");
        const statusOptions = [["pending","Pending"],["under_review","Under review"],["approved","Verified"],["declined","Rejected"]];
        const options = statusOptions.map(([v,label]) => `<option value="${v}" ${(status===v || (v==="declined" && status==="rejected"))?"selected":""}>${label}</option>`).join("");
        return `<tr><td><strong>${escapeHTML(p.full_name || "—")}</strong><small>${escapeHTML(row.user_id || "")}</small></td><td>${escapeHTML(row.institution_name || "—")}<small>${escapeHTML(row.course_of_study || "—")}</small></td><td>${escapeHTML(row.student_id || "—")}</td><td>${escapeHTML(p.state_of_origin || "—")}</td><td>${escapeHTML(row.tracking_id || "—")}</td><td><select class="admin-status" id="status-${id}">${options}</select></td><td><button class="btn btn-primary admin-save" data-id="${id}" type="button">Save</button></td></tr>`;
      }).join("") + "</tbody></table></div>";
    box.querySelectorAll(".admin-save").forEach(btn => btn.addEventListener("click", () => updateApplicationStatus(btn.dataset.id, btn)));
  }
  await loadAdminBankVerifications();
  await loadAdminNinVerifications();
  await loadAdminDocumentReviews(rows);
  await loadAdminReceiptReviews(rows);
  await loadAdminWithdrawalRequests();
}


async function loadAdminBankVerifications() {
  const box = $("admin-bank-verifications");
  if (!box) return;
  box.innerHTML = '<div class="empty">Loading bank details…</div>';
  const { data: payouts, error } = await supabase.from("student_payout_details")
    .select("user_id,account_name,account_number,bank_name,bank_verification_status,bank_admin_note,bank_reviewed_at")
    .order("created_at", { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">Bank verification records could not be loaded: ' + escapeHTML(error.message) + '</div>'; return; }
  if (!payouts?.length) { box.innerHTML = '<div class="empty">No bank details have been submitted yet.</div>'; return; }
  const { data: profiles } = await supabase.from("profiles").select("id,full_name").in("id", payouts.map(p => p.user_id));
  const names = new Map((profiles || []).map(p => [p.id,p.full_name]));
  const statuses = [["pending","Pending"],["under_review","Under Review"],["verified","Verified"],["rejected","Rejected"]];
  box.innerHTML = '<div class="table-wrap"><table class="admin-review-table"><thead><tr><th>Student</th><th>Bank details</th><th>Bank decision</th></tr></thead><tbody>' +
    payouts.map(p => {
      const id=escapeHTML(p.user_id), status=p.bank_verification_status || "pending";
      const actions=statuses.map(([value,label])=>'<button class="btn btn-outline admin-status-action '+(status===value?'is-current':'')+'" data-user-id="'+id+'" data-kind="bank" data-status="'+value+'" type="button">'+label+'</button>').join("");
      return '<tr><td><strong>'+escapeHTML(names.get(p.user_id)||"Student")+'</strong><small>'+id+'</small></td><td>'+escapeHTML(p.account_name)+'<br>'+escapeHTML(p.bank_name)+'<br>'+escapeHTML(p.account_number)+'</td><td><div class="admin-verification-actions"><div class="admin-direct-actions">'+actions+'</div><input id="bank-verification-note-'+id+'" maxlength="500" placeholder="Admin note" value="'+escapeHTML(p.bank_admin_note||"")+'"></div></td></tr>';
    }).join("")+'</tbody></table></div>';
  box.querySelectorAll('.admin-status-action[data-kind="bank"]').forEach(btn=>btn.addEventListener("click",()=>savePayoutVerification(btn.dataset.userId,"bank",btn.dataset.status,btn)));
}

async function loadAdminNinVerifications() {
  const box = $("admin-nin-verifications");
  if (!box) return;
  box.innerHTML = '<div class="empty">Loading NIN records…</div>';
  const { data: payouts, error } = await supabase.from("student_payout_details")
    .select("user_id,nin,nin_verification_status,nin_admin_note,nin_reviewed_at")
    .order("created_at", { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">NIN verification records could not be loaded: ' + escapeHTML(error.message) + '</div>'; return; }
  if (!payouts?.length) { box.innerHTML = '<div class="empty">No NIN records have been submitted yet.</div>'; return; }
  const { data: profiles } = await supabase.from("profiles").select("id,full_name").in("id", payouts.map(p => p.user_id));
  const names = new Map((profiles || []).map(p => [p.id,p.full_name]));
  const statuses = [["pending","Pending"],["under_review","Under Review"],["verified","Verified"],["rejected","Rejected"]];
  box.innerHTML = '<div class="table-wrap"><table class="admin-review-table"><thead><tr><th>Student</th><th>NIN</th><th>NIN decision</th></tr></thead><tbody>' +
    payouts.map(p => {
      const id=escapeHTML(p.user_id), status=p.nin_verification_status || "pending";
      const actions=statuses.map(([value,label])=>'<button class="btn btn-outline admin-status-action '+(status===value?'is-current':'')+'" data-user-id="'+id+'" data-kind="nin" data-status="'+value+'" type="button">'+label+'</button>').join("");
      return '<tr><td><strong>'+escapeHTML(names.get(p.user_id)||"Student")+'</strong><small>'+id+'</small></td><td>'+escapeHTML(p.nin)+'</td><td><div class="admin-verification-actions"><div class="admin-direct-actions">'+actions+'</div><input id="nin-verification-note-'+id+'" maxlength="500" placeholder="Admin note" value="'+escapeHTML(p.nin_admin_note||"")+'"></div></td></tr>';
    }).join("")+'</tbody></table></div>';
  box.querySelectorAll('.admin-status-action[data-kind="nin"]').forEach(btn=>btn.addEventListener("click",()=>savePayoutVerification(btn.dataset.userId,"nin",btn.dataset.status,btn)));
}

async function savePayoutVerification(userId, kind, statusValue, button) {
  const status = statusValue || $(kind+"-verification-"+userId)?.value;
  const note = $(kind+"-verification-note-"+userId)?.value.trim() || null;
  if (!["pending","under_review","verified","rejected"].includes(status)) return;
  const now = new Date().toISOString();
  const update = kind === "bank"
    ? {bank_verification_status:status,bank_admin_note:note,bank_reviewed_at:status==="pending"?null:now}
    : {nin_verification_status:status,nin_admin_note:note,nin_reviewed_at:status==="pending"?null:now};
  const original = button.textContent;
  button.disabled=true; button.textContent="Saving…";
  const {error}=await supabase.from("student_payout_details").update(update).eq("user_id",userId);
  button.disabled=false; button.textContent=original;
  if(error){showMessage("admin-msg",kind.toUpperCase()+" verification update failed: "+error.message);return;}
  showMessage("admin-msg",kind.toUpperCase()+" verification saved immediately.","success");
  if(kind==="bank") await loadAdminBankVerifications(); else await loadAdminNinVerifications();
}

async function loadAdminDocumentReviews(applications) {
  const box = $("admin-documents");
  if (!box) return;
  box.innerHTML = '<div class="empty">Loading student documents…</div>';
  const { data: documents, error } = await supabase.from("student_documents").select("*").order("uploaded_at", { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">Document records could not be loaded: ' + escapeHTML(error.message) + '</div>'; return; }
  if (!documents?.length) { box.innerHTML = '<div class="empty">No student documents have been uploaded yet.</div>'; return; }
  const appMap = new Map(applications.map(a => [a.id, a]));
  const statuses = [["pending","Pending"],["under_review","Under Review"],["approved","Verified"],["rejected","Rejected"]];
  const rows = await Promise.all(documents.map(async doc => {
    const application = appMap.get(doc.application_id) || {};
    const personal = application.personal_details || {};
    const { data: signed } = await supabase.storage.from("loan-documents").createSignedUrl(doc.storage_path, 900);
    const link = signed?.signedUrl ? '<a href="' + escapeHTML(signed.signedUrl) + '" target="_blank" rel="noopener">Open private document</a>' : 'Preview unavailable';
    const status = doc.status || "pending";
    const actions = statuses.map(([value,label])=>'<button class="btn btn-outline admin-status-action '+(status===value?'is-current':'')+'" data-id="'+escapeHTML(doc.id)+'" data-status="'+value+'" type="button">'+label+'</button>').join("");
    return '<tr><td><strong>' + escapeHTML(personal.full_name || doc.user_id) + '</strong><small>' + escapeHTML(application.tracking_id || doc.application_id) + '</small></td><td>' +
      escapeHTML((doc.document_type || "document").replaceAll("_"," ")) + '<small>' + escapeHTML(doc.original_filename) + '</small></td><td>' + link + '<small>' + new Date(doc.uploaded_at).toLocaleString() + '</small></td><td><div class="admin-receipt-actions"><div class="admin-direct-actions">'+actions+'</div><input id="document-note-' + escapeHTML(doc.id) + '" maxlength="500" placeholder="Admin note" value="' + escapeHTML(doc.admin_note || "") + '"></div></td></tr>';
  }));
  box.innerHTML = '<div class="table-wrap"><table class="admin-review-table"><thead><tr><th>Student / Reference</th><th>Document</th><th>File</th><th>Approval</th></tr></thead><tbody>' + rows.join("") + '</tbody></table></div>';
  box.querySelectorAll(".admin-status-action[data-id]").forEach(btn => btn.addEventListener("click", () => saveDocumentReview(btn.dataset.id, btn.dataset.status, btn)));
}
async function saveDocumentReview(documentId, status, button) {
  const note = $("document-note-" + documentId)?.value.trim() || null;
  if (!["pending","under_review","approved","rejected"].includes(status)) return;
  const original = button.textContent;
  button.disabled = true; button.textContent = "Saving…";
  const { error } = await supabase.from("student_documents").update({ status, admin_note: note, reviewed_at: status === "pending" ? null : new Date().toISOString() }).eq("id", documentId);
  button.disabled = false; button.textContent = original;
  if (error) { showMessage("admin-msg", "Document approval failed: " + error.message); return; }
  showMessage("admin-msg", "Document status saved immediately.", "success");
  const {data: applications} = await supabase.from("loan_applications").select("*").order("submitted_at",{ascending:false});
  await loadAdminDocumentReviews(applications || []);
}

async function loadAdminReceiptReviews(applications) {
  const box = $("admin-receipts");
  if (!applications.length) { box.innerHTML = '<div class="empty">No student applications to review.</div>'; return; }
  box.innerHTML = '<div class="empty">Loading private receipts…</div>';
  const ids = applications.map(a => a.id);
  const { data: receipts, error } = await supabase.from("student_receipts").select("*").in("application_id", ids).order("uploaded_at", { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">Receipt records could not be loaded: ' + escapeHTML(error.message) + '</div>'; return; }
  const latest = new Map();
  (receipts || []).forEach(r => { if (!latest.has(r.application_id)) latest.set(r.application_id, r); });
  const receiptRows = await Promise.all(applications.map(async app => {
    const r = latest.get(app.id);
    const p = app.personal_details || {};
    let link = "No receipt uploaded";
    if (r?.storage_path) {
      const { data: signed } = await supabase.storage.from("loan-documents").createSignedUrl(r.storage_path, 900);
      if (signed?.signedUrl) link = `<a href="${escapeHTML(signed.signedUrl)}" target="_blank" rel="noopener">Open private receipt</a>`;
      else link = "Receipt stored (preview unavailable)";
    }
    const receiptStatus = r?.status || "not_uploaded";
    const statuses = [["pending","Pending"],["under_review","Under Review"],["verified","Verified"],["rejected","Rejected"]];
    const actions = r ? statuses.map(([value,label])=>'<button class="btn btn-outline admin-status-action '+(receiptStatus===value?'is-current':'')+'" data-receipt-id="'+escapeHTML(r.id)+'" data-app-id="'+escapeHTML(app.id)+'" data-status="'+value+'" type="button">'+label+'</button>').join("") : "";
    const checked = app.withdrawal_enabled ? "checked" : "";
    const disabled = receiptStatus !== "verified" ? "disabled" : "";
    return `<tr>
      <td><strong>${escapeHTML(p.full_name || "Student")}</strong><small>${escapeHTML(app.tracking_id || "")}</small></td>
      <td>${escapeHTML(app.institution_name || "—")}<small>${escapeHTML(app.student_id || "—")}</small></td>
      <td>${link}<small>${r ? new Date(r.uploaded_at).toLocaleString() : ""}</small></td>
      <td>${r ? '<div class="admin-receipt-actions"><div class="admin-direct-actions">'+actions+'</div><input type="text" id="receipt-note-'+escapeHTML(r.id)+'" maxlength="500" placeholder="Admin note" value="'+escapeHTML(r.admin_note || "")+'"><label><input type="checkbox" id="withdraw-enabled-'+escapeHTML(app.id)+'" '+checked+' '+disabled+'> Enable withdrawal</label><small>Only enable after confirming funds are available.</small><button class="btn btn-outline receipt-withdrawal-save" data-app-id="'+escapeHTML(app.id)+'" data-receipt-id="'+escapeHTML(r.id)+'" type="button">Save withdrawal access</button></div>' : '<small>Waiting for student upload</small>'}</td>
    </tr>`;
  }));
  box.innerHTML = '<div class="table-wrap"><table class="admin-review-table"><thead><tr><th>Student</th><th>Institution / Matric</th><th>Receipt file</th><th>Review &amp; withdrawal control</th></tr></thead><tbody>' + receiptRows.join("") + '</tbody></table></div>';
  box.querySelectorAll(".admin-status-action[data-receipt-id]").forEach(btn => btn.addEventListener("click", () => saveReceiptReview(btn.dataset.appId, btn.dataset.receiptId, btn.dataset.status, btn)));
  box.querySelectorAll(".receipt-withdrawal-save").forEach(btn => btn.addEventListener("click", () => saveReceiptWithdrawalAccess(btn.dataset.appId, btn.dataset.receiptId, btn)));
}
async function saveReceiptReview(applicationId, receiptId, status, button) {
  const note = $("receipt-note-" + receiptId)?.value.trim() || null;
  if (!["pending","under_review","verified","rejected"].includes(status)) return;
  const original = button.textContent;
  button.disabled = true; button.textContent = "Saving…";
  const { error } = await supabase.from("student_receipts").update({
    status, admin_note: note, reviewed_at: status === "pending" ? null : new Date().toISOString()
  }).eq("id", receiptId);
  button.disabled = false; button.textContent = original;
  if (error) { showMessage("admin-msg", "Receipt review failed: " + error.message); return; }
  showMessage("admin-msg", "Receipt status saved immediately. Disbursement settings were not changed.","success");
  const {data: applications} = await supabase.from("loan_applications").select("*").order("submitted_at",{ascending:false});
  await loadAdminReceiptReviews(applications || []);
}
async function saveReceiptWithdrawalAccess(applicationId, receiptId, button) {
  const {data: receipt,error:receiptError} = await supabase.from("student_receipts").select("status").eq("id",receiptId).maybeSingle();
  if (receiptError || receipt?.status !== "verified") {
    showMessage("admin-msg","Verify the tuition receipt before changing withdrawal access.");
    return;
  }
  const enabled = $("withdraw-enabled-" + applicationId)?.checked || false;
  button.disabled = true; button.textContent = "Saving…";
  const {error} = await supabase.from("loan_applications").update({withdrawal_enabled:enabled}).eq("id",applicationId);
  button.disabled = false; button.textContent = "Save withdrawal access";
  if (error) { showMessage("admin-msg","Withdrawal access could not be updated: "+error.message); return; }
  showMessage("admin-msg",enabled?"Withdrawal access enabled.":"Withdrawal access disabled.","success");
}

async function loadAdminWithdrawalRequests() {
  const box = $("admin-withdrawals");
  if (!box) return;
  box.innerHTML = '<div class="empty">Loading withdrawal requests…</div>';
  const { data: requests, error } = await supabase.from("withdrawal_requests").select("*").order("requested_at", { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">Could not load requests: ' + escapeHTML(error.message) + '</div>'; return; }
  if (!requests?.length) { box.innerHTML = '<div class="empty">No withdrawal requests yet.</div>'; return; }
  const appIds = [...new Set(requests.map(r => r.application_id))];
  const userIds = [...new Set(requests.map(r => r.user_id))];
  const [{ data: apps }, { data: payouts }] = await Promise.all([
    supabase.from("loan_applications").select("id,tracking_id,personal_details,institution_name").in("id", appIds),
    supabase.from("student_payout_details").select("user_id,account_name,account_number,bank_name,nin").in("user_id", userIds)
  ]);
  const appMap = new Map((apps || []).map(a => [a.id,a]));
  const payoutMap = new Map((payouts || []).map(p => [p.user_id,p]));
  box.innerHTML = '<div class="table-wrap"><table class="admin-review-table"><thead><tr><th>Student</th><th>Tracking ID</th><th>Bank account for payout</th><th>Amount</th><th>Requested</th><th>Outcome</th><th>Admin note</th><th>Action</th></tr></thead><tbody>' +
    requests.map(r => {
      const app = appMap.get(r.application_id) || {}, p = app.personal_details || {}, bank = payoutMap.get(r.user_id) || {};
      const id = escapeHTML(r.id);
      const options = ["requested","paid","declined"].map(v => `<option value="${v}" ${r.status===v?"selected":""}>${v}</option>`).join("");
      const bankDetails = bank.account_number
        ? `<strong>${escapeHTML(bank.account_name)}</strong><small>${escapeHTML(bank.bank_name)} · ${escapeHTML(bank.account_number)}</small><details class="admin-nin-detail"><summary>NIN on file</summary><small>${escapeHTML(bank.nin || "Not available")}</small></details>`
        : '<small>Bank details not available</small>';
      return `<tr><td><strong>${escapeHTML(p.full_name || r.user_id)}</strong><small>${escapeHTML(app.institution_name || "")}</small></td><td>${escapeHTML(app.tracking_id || "—")}</td><td>${bankDetails}</td><td>₦${Number(r.amount).toLocaleString("en-NG")}</td><td>${new Date(r.requested_at).toLocaleString()}</td><td><select id="withdraw-status-${id}">${options}</select></td><td><input type="text" id="withdraw-note-${id}" maxlength="500" value="${escapeHTML(r.admin_note || "")}" placeholder="Payment note"></td><td><button class="btn btn-primary withdrawal-review-save" data-id="${id}" type="button">Save</button> <button class="btn btn-outline withdrawal-mark-paid" data-id="${id}" type="button">Mark as Disbursed</button></td></tr>`;
    }).join("") + '</tbody></table></div>';
  box.querySelectorAll(".withdrawal-review-save").forEach(btn => btn.addEventListener("click", () => updateWithdrawalRequest(btn.dataset.id, btn)));
  box.querySelectorAll(".withdrawal-mark-paid").forEach(btn => btn.addEventListener("click", () => markWithdrawalAsDisbursed(btn.dataset.id, btn)));
}

async function markWithdrawalAsDisbursed(id, button) {
  const select = $("withdraw-status-" + id);
  if (!select) return;
  select.value = "paid";
  await updateWithdrawalRequest(id, button);
}

async function updateWithdrawalRequest(id, button) {
  const status = $("withdraw-status-" + id)?.value;
  const note = $("withdraw-note-" + id)?.value.trim() || null;
  if (status === "paid" && !window.confirm("Confirm that the ₦115,000 payout has actually been completed?")) return;
  button.disabled = true; button.textContent = "Saving…";
  const { error } = await supabase.from("withdrawal_requests").update({
    status, admin_note: note, processed_at: status === "requested" ? null : new Date().toISOString()
  }).eq("id", id);
  button.disabled = false; button.textContent = "Save";
  if (error) { showMessage("admin-msg", "Could not update withdrawal request: " + error.message); return; }
  showMessage("admin-msg", "Withdrawal request updated.", "success");
  await loadAdminWithdrawalRequests();
}

async function bulkUpdateApplications(status, confirmed = false) {
  const labels = { approved: "APPROVE ALL", under_review: "MOVE ALL TO UNDER REVIEW", rejected: "REJECT ALL", pending: "RESET ALL TO PENDING" };
  const label = labels[status] || status;
  if (!confirmed && !window.confirm("Are you sure you want to update ALL applications?")) return;
  const buttons = document.querySelectorAll(".bulk-status-btn");
  buttons.forEach(button => button.disabled = true);
  clearMessage("admin-msg");
  const databaseStatus = status === "rejected" ? "declined" : status;
  const { error } = await supabase.from("loan_applications")
    .update({ status: databaseStatus })
    .neq("id", "00000000-0000-0000-0000-000000000000");
  buttons.forEach(button => button.disabled = false);
  if (error) {
    showMessage("admin-msg", "Bulk status update failed: " + error.message);
    return;
  }
  showMessage("admin-msg", `All applications have been updated to ${statusText(status)}.`, "success");
  await loadAdminDashboard();
}

async function updateApplicationStatus(id, button) {
  const select = $("status-" + id);
  if (!select) return;
  button.disabled = true; button.textContent = "Saving…";
  const { error } = await supabase.from("loan_applications").update({ status: select.value }).eq("id", id);
  button.disabled = false; button.textContent = "Save";
  if (error) { showMessage("admin-msg", "Status update failed: " + error.message); return; }
  showMessage("admin-msg", "Application status updated successfully.", "success");
  await loadAdminDashboard();
}
function setDashboardTab(tab) {
  const validTabs = ["overview", "application", "settings"];
  if (!validTabs.includes(tab)) tab = "overview";
  activeDashboardTab = tab;
  const tabs = { overview: "menu-overview", application: "menu-application", settings: "menu-settings" };
  Object.entries(tabs).forEach(([key, id]) => {
    const button = $(id);
    if (button) {
      button.classList.toggle("active", key === tab);
      button.setAttribute("aria-current", key === tab ? "page" : "false");
    }
  });
  // Show one complete dashboard page at a time.
  const selected = tab === "overview" ? "home" : tab === "application" ? "details" : "settings";
  document.querySelectorAll("#dashboard-view [data-dashboard-section]").forEach(section => {
    section.classList.toggle("dashboard-tab-active", section.dataset.dashboardSection === selected);
    section.setAttribute("aria-hidden", section.dataset.dashboardSection === selected ? "false" : "true");
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function showStudentDetailsForm(application = null, savedPayout = undefined, requirePayoutCompletion = false) {
  const personal = application?.personal_details || {};
  const education = application?.education_details || {};
  $("app-full-name").value = personal.full_name || currentUser.user_metadata?.full_name || "";
  $("app-email").value = currentUser.email || personal.email || "";
  $("app-phone").value = personal.phone_number || "";
  $("app-institution").value = application?.institution_name || education.institution_name || "";
  $("app-student-id").value = application?.student_id || education.student_id || "";
  $("app-course").value = application?.course_of_study || education.course_of_study || "";
  $("app-level").value = education.current_level || "";
  $("app-state").value = personal.state_of_origin || "";
  $("app-account-name").value = savedPayout?.account_name || "";
  $("app-account-number").value = savedPayout?.account_number || "";
  $("app-bank-name").value = savedPayout?.bank_name || "";
  const bankSelect = $("app-bank-name");
  const ensureBankOption = value => {
    if (!value || Array.from(bankSelect.options).some(option => option.value === value)) return;
    const customOption = document.createElement("option");
    customOption.value = value;
    customOption.textContent = value + " (saved account)";
    bankSelect.add(customOption);
  };
  $("app-nin").value = savedPayout?.nin || "";
  if (savedPayout?.bank_name) {
    ensureBankOption(savedPayout.bank_name);
    $("app-bank-name").value = savedPayout.bank_name;
  }
  if (savedPayout === undefined && currentUser) {
    const { data: payout, error: payoutLoadError } = await supabase
      .from("student_payout_details")
      .select("account_name,account_number,bank_name,nin,bank_verification_status,bank_admin_note,nin_verification_status,nin_admin_note")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (payoutLoadError) console.warn("Could not load saved payout details:", payoutLoadError.message);
    if (payout) {
      $("app-account-name").value = payout.account_name || "";
      $("app-account-number").value = payout.account_number || "";
      ensureBankOption(payout.bank_name || "");
      $("app-bank-name").value = payout.bank_name || "";
      $("app-nin").value = payout.nin || "";
    }
  }
  $("app-data-consent").checked = false;
  const existing = Boolean(application?.id);
  ["app-full-name","app-institution","app-student-id","app-course"].forEach(id => { $(id).readOnly = false; });
  $("app-state").disabled = false;
  $("application-form").dataset.existingApplicationId = application?.id || "";
  $("application-form").dataset.requiresPayoutCompletion = requirePayoutCompletion ? "yes" : "no";
  $("application-form").resetWizard?.();
  $("legacy-details-notice").style.display = requirePayoutCompletion ? "block" : "none";
  $("details-page-heading").textContent = existing ? "Update your student details" : "Start your student support application";
  $("details-page-copy").textContent = existing
    ? "Review or correct your information below. Your application reference and review status will stay the same."
    : "Follow the five guided steps below to complete and submit your application.";
  $("submit-application").textContent = requirePayoutCompletion ? "Done" : (existing ? "Save details and continue" : "Continue to dashboard");
  $("application-form-panel").style.display = "block";
  showView("student-details");
}

async function loadApplication() {
  clearMessage("dashboard-msg");
  const { data, error } = await supabase
    .from("loan_applications")
    .select("id,tracking_id,status,institution_name,student_id,course_of_study,personal_details,education_details,submitted_at,withdrawal_enabled")
    .eq("user_id", currentUser.id)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    showMessage("dashboard-msg", "We could not load your application record. Please refresh or contact programme support.");
    console.warn("Application load error:", error.message);
    return;
  }
  if (!data) {
    currentApplicationRecord = null;
    await showStudentDetailsForm(null);
    $("stat-application").textContent = "Not submitted";
    $("stat-status").textContent = "—";
    $("stat-status").closest(".stat-card")?.classList.remove("status-pending","status-under-review","status-approved","status-rejected");
    $("status-badge").classList.remove("status-pending","status-under-review","status-approved","status-rejected");
    $("application-status-panel").classList.remove("status-pending","status-under-review","status-approved","status-rejected");
    $("stat-tracking").textContent = "—";
    $("tracking-copy").dataset.copy = "";
    return;
  }

  currentApplicationRecord = data;
  const { data: savedPayout, error: payoutLookupError } = await supabase
    .from("student_payout_details")
    .select("account_name,account_number,bank_name,nin")
    .eq("user_id", currentUser.id)
    .maybeSingle();
  if (payoutLookupError) {
    console.warn("Required bank/NIN details could not be checked:", payoutLookupError.message);
    showView("student-details");
    $("application-form-panel").style.display = "none";
    showMessage("details-msg", "We could not verify your saved Bank Details and NIN. Please refresh or contact programme support before accessing your dashboard.");
    return false;
  }
  const missingPayoutFields = ["nin","bank_name","account_number","account_name"]
    .filter(key => !String(savedPayout?.[key] ?? "").trim());
  // Legacy applicants submitted before the bank/NIN requirement was introduced.
  // The observed transition in existing records is between 24 and 28 Nov 2026.
  const legacyCutoff = new Date("2026-11-25T00:00:00+01:00");
  const isLegacyApplicant = Boolean(data.submitted_at && new Date(data.submitted_at) < legacyCutoff);
  if (missingPayoutFields.length && isLegacyApplicant) {
    await showStudentDetailsForm(data, savedPayout || null, true);
    return false;
  }
  if (missingPayoutFields.length && !isLegacyApplicant) {
    showView("student-details");
    $("application-form-panel").style.display = "none";
    showMessage("details-msg", "Your account details need assistance from programme support. Please contact support@allconnect.com.ng.");
    return false;
  }
  if (!data.tracking_id) {
    const trackingId = await generateApplicationTrackingId();
    const { error: trackingError } = await supabase.from("loan_applications")
      .update({ tracking_id: trackingId }).eq("id", data.id).eq("user_id", currentUser.id);
    if (!trackingError) data.tracking_id = trackingId;
    else console.warn("Could not assign a tracking ID to the existing application:", trackingError.message);
  }
  const personalDetails = data.personal_details || {};
  const hasRequiredDetails = Boolean(
    personalDetails.full_name && personalDetails.state_of_origin &&
    data.institution_name && data.student_id && data.course_of_study
  );
  if (!hasRequiredDetails) {
    await showStudentDetailsForm(data, savedPayout || null, false);
    return false;
  }

  showView("dashboard");
  activeDashboardTab = "overview";
  $("application-status-panel").dataset.hasApp = "yes";
  $("application-status-panel").dataset.applicationId = data.id;
  $("application-form-panel").style.display = "none";
  await loadReceiptWorkflow(data);
  await loadStudentDocuments(data);
  $("application-status-panel").style.display = "block";
  const personal = data.personal_details || {};
  const identityPanel = $("identity-verification-panel");
  if (identityPanel && savedPayout) {
    identityPanel.style.display = "block";
    const bankStatus = savedPayout.bank_verification_status || "pending";
    const ninStatus = savedPayout.nin_verification_status || "pending";
    const bankPill = $("student-bank-verification-status");
    const ninPill = $("student-nin-verification-status");
    bankPill.textContent = ({pending:"Pending",verified:"Verified",rejected:"Rejected"}[bankStatus] || "Pending");
    bankPill.className = "receipt-status-pill " + bankStatus;
    ninPill.textContent = ({pending:"Pending",verified:"Verified",rejected:"Rejected"}[ninStatus] || "Pending");
    ninPill.className = "receipt-status-pill " + ninStatus;
    $("student-bank-verification-note").textContent = savedPayout.bank_admin_note || (bankStatus==="pending" ? "Awaiting admin review." : "Decision recorded by the administration team.");
    $("student-nin-verification-note").textContent = savedPayout.nin_admin_note || (ninStatus==="pending" ? "Awaiting admin review." : "Decision recorded by the administration team.");
  }
  const status = statusText(data.status);
  $("stat-application").textContent = "Submitted";
  applyStudentStatusTheme(data.status || "pending");
  $("stat-tracking").textContent = data.tracking_id || "—";
  $("tracking-copy").dataset.copy = data.tracking_id || "";
  const rows = [
    ["Application reference", data.tracking_id],
    ["Application status", status],
    ["Applicant name", personal.full_name || currentUser.user_metadata?.full_name],
    ["Email address", personal.email || currentUser.email],
    ["Phone number", personal.phone_number],
    ["Institution", data.institution_name],
    ["Student ID / Matric Number", data.student_id],
    ["Course of study", data.course_of_study],
    ["Current level", (data.education_details || {}).current_level],
    ["State of origin", personal.state_of_origin],
    ["Submitted on", data.submitted_at ? new Date(data.submitted_at).toLocaleString() : "—"]
  ];
  $("application-details").innerHTML = rows.map(([label, value]) =>
    `<div class="detail"><small>${escapeHTML(label)}</small><strong>${escapeHTML(value || "—")}</strong></div>`
  ).join("");
  setDashboardTab(activeDashboardTab);
  return true;
}

async function loadReceiptWorkflow(application) {
  const panel = $("receipt-wallet-panel");
  if (!panel || !application?.id) return;
  panel.style.display = activeDashboardTab === "overview" ? "block" : "none";
  clearMessage("receipt-msg");
  const { data: receipt, error: receiptError } = await supabase.from("student_receipts")
    .select("*").eq("application_id", application.id)
    .order("uploaded_at", { ascending: false }).limit(1).maybeSingle();
  if (receiptError) {
    showMessage("receipt-msg", "Could not load receipt status: " + receiptError.message);
    return;
  }
  const pill = $("receipt-status-pill");
  const uploadArea = $("receipt-upload-area");
  const current = $("receipt-current");
  const status = receipt?.status || "not_uploaded";
  if (pill) {
    pill.textContent = status === "not_uploaded" ? "Not uploaded" : status === "verified" ? "Approved" : status.replaceAll("_"," ");
    pill.className = "receipt-status-pill " + (["pending","verified","rejected"].includes(status) ? status : "");
  }
  if (receipt) {
    current.style.display = "block";
    const { data: signed } = await supabase.storage.from("loan-documents").createSignedUrl(receipt.storage_path, 900);
    current.innerHTML = `<strong>Latest receipt:</strong> ${escapeHTML(receipt.original_filename)} · ${escapeHTML(status.replaceAll("_"," "))}` +
      (signed?.signedUrl ? ` · <a href="${escapeHTML(signed.signedUrl)}" target="_blank" rel="noopener">View your receipt</a>` : "") +
      (receipt.admin_note ? `<br><strong>Admin note:</strong> ${escapeHTML(receipt.admin_note)}` : "");
  } else current.style.display = "none";
  const canReplace = !receipt || status === "rejected";
  uploadArea.style.display = canReplace ? "grid" : "none";
  const requestButton = $("request-withdrawal-btn");
  const requestHelp = $("withdrawal-explanation");
  const enabled = application.withdrawal_enabled === true;
  const eligible = status === "verified" && enabled;
  const { data: request, error: requestError } = await supabase.from("withdrawal_requests")
    .select("*").eq("application_id", application.id).maybeSingle();
  updateApplicationProgress(application, receipt, request);
  if (requestError) showMessage("receipt-msg", "Could not load withdrawal request: " + requestError.message);
  if (request) {
    requestButton.disabled = true;
    requestButton.textContent = request.status === "paid" ? "Marked as paid" : request.status === "declined" ? "Request declined" : "Request submitted";
    $("withdrawal-request-status").style.display = "block";
    $("withdrawal-request-status").textContent = request.status === "paid"
      ? "The admin has recorded this request as paid."
      : request.status === "declined"
        ? "Your request was declined. Please contact support for details."
        : "Your withdrawal request has been received and is awaiting admin processing.";
    if (request.admin_note) $("withdrawal-request-status").textContent += " Admin note: " + request.admin_note;
  } else {
    $("withdrawal-request-status").style.display = "none";
    requestButton.disabled = !eligible;
    requestButton.textContent = eligible ? "Request ₦115,000 withdrawal" : "Withdrawal locked";
    requestHelp.textContent = eligible
      ? "Your receipt is verified and the administrator has enabled withdrawal because funds are available. You may now submit a request."
      : status !== "verified"
        ? "Withdrawal is locked until your school-fee receipt is verified."
        : "Your receipt is verified. Withdrawal will open only when an administrator confirms funds are available.";
  }
  requestButton.dataset.applicationId = application.id;
}


async function loadStudentDocuments(application) {
  const panel = $("document-review-panel");
  if (!panel || !application?.id) return;
  panel.style.display = "block";
  const box = $("student-document-list");
  box.innerHTML = '<div class="empty">Loading your document status…</div>';
  const { data: documents, error } = await supabase.from("student_documents").select("*").eq("application_id", application.id).order("uploaded_at", { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">Could not load document status: ' + escapeHTML(error.message) + '</div>'; return; }
  if (!documents?.length) { box.innerHTML = '<p class="muted">No supporting document has been uploaded for this application yet.</p>'; return; }
  const rows = await Promise.all(documents.map(async doc => {
    const { data: signed } = await supabase.storage.from("loan-documents").createSignedUrl(doc.storage_path, 900);
    const link = signed?.signedUrl ? ' · <a href="' + escapeHTML(signed.signedUrl) + '" target="_blank" rel="noopener">View file</a>' : "";
    const label = doc.status.charAt(0).toUpperCase() + doc.status.slice(1);
    return '<div class="receipt-current"><strong>' + escapeHTML(doc.document_type.replaceAll("_"," ")) + '</strong> · ' + escapeHTML(doc.original_filename) +
      '<br><span class="receipt-status-pill ' + escapeHTML(doc.status) + '">' + escapeHTML(label) + '</span>' + link +
      (doc.admin_note ? '<br><strong>Admin note:</strong> ' + escapeHTML(doc.admin_note) : "") + '<br><small>' + new Date(doc.uploaded_at).toLocaleString() + '</small></div>';
  }));
  box.innerHTML = rows.join("");
}
async function handleDocumentUpload() {
  const applicationId = $("application-status-panel")?.dataset.applicationId;
  const file = $("supporting-document-file")?.files?.[0];
  const type = $("supporting-document-type")?.value || "supporting_document";
  if (!currentUser || !applicationId) return showMessage("document-msg", "Your application could not be identified. Refresh and try again.");
  if (!file) return showMessage("document-msg", "Please choose a document first.");
  if (!["application/pdf","image/jpeg","image/png"].includes(file.type)) return showMessage("document-msg", "Upload a PDF, JPG or PNG document only.");
  if (file.size > 10 * 1024 * 1024) return showMessage("document-msg", "The document must be 10 MB or smaller.");
  const button = $("upload-document-btn"); button.disabled = true; button.textContent = "Uploading securely…"; clearMessage("document-msg");
  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
  const path = currentUser.id + "/" + applicationId + "/document-" + Date.now() + "." + ext;
  try {
    const { error: uploadError } = await supabase.storage.from("loan-documents").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error: insertError } = await supabase.from("student_documents").insert({
      application_id: applicationId, user_id: currentUser.id, document_type: type, storage_path: path,
      original_filename: file.name.slice(0,240), mime_type: file.type, size_bytes: file.size, status: "pending"
    });
    if (insertError) { await supabase.storage.from("loan-documents").remove([path]); throw insertError; }
    $("supporting-document-file").value = "";
    showMessage("document-msg", "Document uploaded. It is waiting for admin approval.", "success");
    await loadStudentDocuments({ id: applicationId });
  } catch (err) { showMessage("document-msg", "Document upload failed: " + (err.message || "Please try again.")); }
  finally { button.disabled = false; button.textContent = "Upload document securely"; }
}

async function handleReceiptUpload() {
  const applicationId = $("application-status-panel")?.dataset.applicationId;
  const file = $("school-fee-receipt")?.files?.[0];
  if (!currentUser || !applicationId) return showMessage("receipt-msg", "Your application could not be identified. Refresh and try again.");
  if (!file) return showMessage("receipt-msg", "Please choose your school-fee receipt first.");
  const allowed = ["application/pdf","image/jpeg","image/png"];
  if (!allowed.includes(file.type)) return showMessage("receipt-msg", "Upload a PDF, JPG or PNG receipt only.");
  if (file.size > 10 * 1024 * 1024) return showMessage("receipt-msg", "The receipt must be 10 MB or smaller.");
  const button = $("upload-receipt-btn");
  button.disabled = true; button.textContent = "Uploading securely…";
  clearMessage("receipt-msg");
  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
  const path = `${currentUser.id}/${applicationId}/receipt-${Date.now()}.${ext}`;
  try {
    const { error: uploadError } = await supabase.storage.from("loan-documents").upload(path, file, {
      contentType: file.type, upsert: false
    });
    if (uploadError) throw uploadError;
    const { error: insertError } = await supabase.from("student_receipts").insert({
      application_id: applicationId, user_id: currentUser.id, storage_path: path,
      original_filename: file.name.slice(0,240), mime_type: file.type, size_bytes: file.size, status: "pending"
    });
    if (insertError) {
      await supabase.storage.from("loan-documents").remove([path]);
      throw insertError;
    }
    $("school-fee-receipt").value = "";
    showMessage("receipt-msg", "Receipt uploaded successfully. It is now waiting for admin verification.", "success");
    const { data: app } = await supabase.from("loan_applications").select("id,status,withdrawal_enabled").eq("id", applicationId).maybeSingle();
    if (app) await loadReceiptWorkflow(app);
    showMessage("receipt-msg", "Receipt uploaded successfully. It is now waiting for admin verification.", "success");
  } catch (err) {
    showMessage("receipt-msg", "Receipt upload failed: " + (err.message || "Please try again."));
  } finally {
    button.disabled = false; button.textContent = "Upload receipt securely";
  }
}

async function requestStudentWithdrawal() {
  const button = $("request-withdrawal-btn");
  const applicationId = button.dataset.applicationId;
  if (!applicationId || button.disabled) return;
  if (!window.confirm("Submit a request for the ₦115,000 student support allocation? This is a request only, not an instant payment.")) return;
  button.disabled = true; button.textContent = "Submitting…";
  const { error } = await supabase.from("withdrawal_requests").insert({
    application_id: applicationId, user_id: currentUser.id, amount: 115000, status: "requested"
  });
  if (error) {
    showMessage("receipt-msg", "Could not submit withdrawal request: " + error.message);
    button.disabled = false; button.textContent = "Request ₦115,000 withdrawal";
    return;
  }
  showMessage("receipt-msg", "Your withdrawal request has been submitted.", "success");
  const { data: app } = await supabase.from("loan_applications").select("id,status,withdrawal_enabled").eq("id", applicationId).maybeSingle();
  if (app) await loadReceiptWorkflow(app);
}

async function handleRegister(event) {
  event.preventDefault(); clearMessage("register-msg");
  const fullName = $("register-name").value.trim();
  const email = $("register-email").value.trim();
  const password = $("register-password").value;
  if (!fullName || password.length < 8) {
    showMessage("register-msg", "Enter your full name and a password of at least 8 characters."); return;
  }
  const button = event.submitter; button.disabled = true; button.textContent = "Creating account…";
  try {
    const { data, error } = await supabase.auth.signUp({
      email, password, options: { data: { full_name: fullName } }
    });
    if (error) throw error;
    if (data.user) await saveProfile(data.user, fullName);
    if (data.session) {
      currentUser = data.user; setNavigation(); await routeSignedInUser();
    } else {
      showMessage("register-msg", "Your account has been created. Please check your email and confirm it, then log in. If you do not see the email, check Spam/Junk.", "success");
      $("register-form").reset();
    }
  } catch (err) {
    showMessage("register-msg", err.message || "Registration failed. Please try again.");
  } finally { button.disabled = false; button.textContent = "Create account"; }
}

async function handleLogin(event) {
  event.preventDefault(); clearMessage("login-msg");
  const button = event.submitter; button.disabled = true; button.textContent = "Signing in…";
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $("login-email").value.trim(), password: $("login-password").value
    });
    if (error) throw error;
    currentUser = data.user; setNavigation(); await saveProfile(currentUser); await routeSignedInUser();
  } catch (err) {
    showMessage("login-msg", err.message || "Login failed. Check your email and password.");
  } finally { button.disabled = false; button.textContent = "Log in securely"; }
}

async function handlePasswordChange(event) {
  event.preventDefault(); clearMessage("password-msg");
  const currentPassword = $("current-password").value, newPassword = $("new-password").value, confirmPassword = $("confirm-password").value;
  if (newPassword.length < 8) return showMessage("password-msg", "New password must contain at least 8 characters.");
  if (newPassword !== confirmPassword) return showMessage("password-msg", "The new passwords do not match.");
  if (!currentUser?.email) return showMessage("password-msg", "Please log in again before changing your password.");
  const button = $("change-password-btn"); button.disabled = true; button.textContent = "Updating…";
  try {
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email: currentUser.email, password: currentPassword });
    if (verifyError) throw new Error("Your current password is incorrect.");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    $("password-form").reset(); showMessage("password-msg", "Your password has been changed successfully.", "success");
  } catch (err) { showMessage("password-msg", err.message || "Could not update password. Please try again."); }
  finally { button.disabled = false; button.textContent = "Update password"; }
}

async function generateApplicationTrackingId() {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const bytes = new Uint8Array(4);
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const suffix = Array.from(bytes, value => alphabet[value % alphabet.length]).join("");
  return "AC-2026-" + suffix;
}

async function handleApplication(event) {
  event.preventDefault();
  if (!currentUser || submitting) return;
  clearMessage("details-msg");
  const form = $("application-form");
  const existingApplicationId = form.dataset.existingApplicationId || "";
  const completingMissingDetails = form.dataset.requiresPayoutCompletion === "yes";
  const fullName = $("app-full-name").value.trim();
  const email = $("app-email").value.trim();
  const phone = $("app-phone").value.trim();
  const institution = $("app-institution").value.trim();
  const studentId = $("app-student-id").value.trim();
  const course = $("app-course").value.trim();
  const currentLevel = $("app-level").value;
  const state = $("app-state").value;
  const accountName = $("app-account-name").value.trim();
  const accountNumber = $("app-account-number").value.trim();
  const bankName = $("app-bank-name").value.trim();
  const nin = $("app-nin").value.trim();
  const consent = $("app-data-consent").checked;
  const messageId = "details-msg";

  if (![fullName, email, phone, institution, studentId, course, currentLevel, state, accountName, accountNumber, bankName, nin].every(Boolean)) {
    showMessage(messageId, "Please complete all four sections. Every required field must be filled in."); return;
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    showMessage(messageId, "Enter a valid phone number with 10 to 15 digits."); return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showMessage(messageId, "The email address linked to your account is not valid. Please log in again."); return;
  }
  if (!/^[0-9]{10}$/.test(accountNumber)) {
    showMessage(messageId, "Please enter a valid 10-digit bank account number."); return;
  }
  if (!/^[0-9]{11}$/.test(nin)) {
    showMessage(messageId, "Please enter a valid 11-digit NIN."); return;
  }
  if (!consent) {
    showMessage(messageId, "Please confirm that the information is accurate before continuing."); return;
  }

  if (!existingApplicationId && new Date() >= new Date("2026-12-16T00:00:00+01:00")) {
    showMessage(messageId, "The application submission period closed on 15 December 2026."); return;
  }

  submitting = true;
  const button = $("submit-application");
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = "Saving your details…";
  try {
    const existingTrackingId = currentApplicationRecord?.tracking_id || "";
    const trackingId = existingTrackingId || await generateApplicationTrackingId();
    $("confirmation-tracking-id").textContent = trackingId;
    const details = {
      institution_name: institution,
      student_id: studentId,
      course_of_study: course,
      tracking_id: trackingId,
      personal_details: { ...(currentApplicationRecord?.personal_details || {}), full_name: fullName, email, phone_number: phone, state_of_origin: state },
      education_details: { ...(currentApplicationRecord?.education_details || {}), institution_name: institution, student_id: studentId, course_of_study: course, current_level: currentLevel }
    };
    let applicationId = existingApplicationId;
    let newlyCreatedApplication = false;

    if (applicationId) {
      const { error } = await supabase.from("loan_applications")
        .update(details).eq("id", applicationId).eq("user_id", currentUser.id);
      if (error) throw error;
    } else {
      const payload = {
        ...details,
        user_id: currentUser.id,
        loan_type: "institutional",
        submitted_at: new Date().toISOString()
      };
      const { data: created, error } = await supabase
        .from("loan_applications").insert(payload).select("id").single();
      if (error) throw error;
      applicationId = created.id;
      newlyCreatedApplication = true;

      // Keep the new record ID immediately so a later payout-save retry updates
      // this application instead of accidentally inserting a duplicate.
      form.dataset.existingApplicationId = applicationId;
      currentApplicationRecord = { ...details, id: applicationId, user_id: currentUser.id };
    }

    const { error: payoutError } = await supabase.from("student_payout_details").upsert({
      user_id: currentUser.id,
      account_name: accountName,
      account_number: accountNumber,
      bank_name: bankName,
      nin,
      consent_confirmed: true
    }, { onConflict: "user_id" });
    if (payoutError) throw payoutError;

    await saveProfile(currentUser, fullName);
    form.dataset.existingApplicationId = applicationId;
    currentApplicationRecord = { ...(currentApplicationRecord || {}), ...details, id: applicationId, user_id: currentUser.id };

    // Once both the application and payout details are saved, close the form
    // and take every student directly to their dashboard.
    const dashboardReady = await loadApplication();
    if (newlyCreatedApplication) {
      $("confirmation-tracking-id").textContent = trackingId;
      showView("confirmation");
    } else if (dashboardReady) {
      showView("dashboard");
      showMessage("dashboard-msg", completingMissingDetails
        ? "Welcome back! Your Bank Details and NIN Verification have been saved successfully. You can now access your dashboard."
        : "Your details have been saved. Your existing tracking reference and application status have been kept.", "success");
    }
  } catch (err) {
    console.error("Applicant details submission failed:", err);
    showMessage(messageId, "We could not save your details. Please check your connection and try again. " + (err.message || ""));
  } finally {
    submitting = false;
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

async function logout() {
  await supabase.auth.signOut();
  currentUser = null; $("admin-view")?.remove(); setNavigation(); showView("home");
}

function updateDeadlineCountdown() {
  const deadline = new Date("2026-12-16T00:00:00+01:00");
  const now = new Date();
  const remaining = deadline.getTime() - now.getTime();
  const message = $("deadline-countdown-message");
  if (remaining <= 0) {
    ["countdown-days","countdown-hours","countdown-minutes"].forEach(id => { if ($(id)) $(id).textContent = "0"; });
    if (message) message.textContent = "The application deadline has passed.";
    return;
  }
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  if ($("countdown-days")) $("countdown-days").textContent = String(days);
  if ($("countdown-hours")) $("countdown-hours").textContent = String(hours).padStart(2,"0");
  if ($("countdown-minutes")) $("countdown-minutes").textContent = String(minutes).padStart(2,"0");
  if (message) message.textContent = "Time remaining to complete your application.";
}

function addPageScrollControls() {
  if (document.getElementById("page-scroll-controls")) return;
  const controls = document.createElement("div");
  controls.id = "page-scroll-controls";
  controls.className = "page-scroll-controls";
  controls.innerHTML = '<button type="button" id="scroll-page-top" aria-label="Scroll to top" title="Scroll to top">↑</button><button type="button" id="scroll-page-bottom" aria-label="Scroll to bottom" title="Scroll to bottom">↓</button>';
  document.body.appendChild(controls);
  document.getElementById("scroll-page-top").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  document.getElementById("scroll-page-bottom").addEventListener("click", () => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }));
}


function initApplicationWizard() {
  const form = $("application-form");
  if (!form || form.dataset.wizardReady === "yes") return;
  const sections = Array.from(form.querySelectorAll(":scope > .application-form-section"));
  const review = $("application-review-step");
  const next = $("application-wizard-next");
  const back = $("application-wizard-back");
  const submit = $("submit-application");
  const names = ["Personal Information","Education Details","Bank Details","NIN Verification","Review & Submit"];
  let step = 0;
  const total = 5;
  const fieldsByStep = [
    ["app-full-name","app-email","app-phone","app-state"],
    ["app-institution","app-course","app-student-id","app-level"],
    ["app-bank-name","app-account-number","app-account-name"],
    ["app-nin","app-data-consent"]
  ];
  const valueFor = id => {
    const el = $(id);
    if (!el) return "—";
    if (el.type === "checkbox") return el.checked ? "Confirmed" : "Not confirmed";
    return (el.value || "").trim() || "—";
  };
  function renderReview() {
    const labels = [
      ["Full Name","app-full-name"],["Email Address","app-email"],["Phone Number","app-phone"],["State of Origin","app-state"],
      ["Institution","app-institution"],["Course of Study","app-course"],["Matric Number","app-student-id"],["Current Level","app-level"],
      ["Bank Name","app-bank-name"],["Account Number","app-account-number"],["Account Name","app-account-name"],["NIN","app-nin"]
    ];
    $("application-review-summary").innerHTML = labels.map(([label,id]) =>
      '<div class="wizard-review-item"><small>'+label+'</small><strong></strong></div>'
    ).join("");
    Array.from($("application-review-summary").children).forEach((item,index) => {
      item.querySelector("strong").textContent = valueFor(labels[index][1]);
    });
  }
  function showStep(target) {
    step = Math.max(0,Math.min(total-1,target));
    sections.forEach((section,index) => { section.hidden = index !== step; });
    review.hidden = step !== 4;
    back.disabled = step === 0;
    next.hidden = step === 4;
    submit.style.display = step === 4 ? "inline-flex" : "none";
    $("application-wizard-step-label").textContent = "Step " + (step+1) + " of " + total;
    $("application-wizard-step-name").textContent = names[step];
    $("application-wizard-bar").style.width = (((step+1)/total)*100) + "%";
    Array.from($("application-wizard-dots").children).forEach((dot,index) => {
      dot.classList.toggle("active",index===step);
      dot.classList.toggle("done",index<step);
    });
    if(step===4) renderReview();
    const heading = $("application-form-panel");
    if(heading) heading.scrollIntoView({behavior:"smooth",block:"start"});
  }
  function validateStep() {
    for (const id of fieldsByStep[step] || []) {
      const field = $(id);
      if (!field || !field.reportValidity()) return false;
    }
    if(step===0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($("app-email").value.trim())) {
      $("app-email").setCustomValidity("Please use the email address linked to your account.");
      $("app-email").reportValidity(); $("app-email").setCustomValidity(""); return false;
    }
    if(step===2 && !/^[0-9]{10}$/.test($("app-account-number").value.trim())) {
      $("app-account-number").setCustomValidity("Enter a valid 10-digit account number.");
      $("app-account-number").reportValidity(); $("app-account-number").setCustomValidity(""); return false;
    }
    if(step===3 && !/^[0-9]{11}$/.test($("app-nin").value.trim())) {
      $("app-nin").setCustomValidity("Enter a valid 11-digit NIN.");
      $("app-nin").reportValidity(); $("app-nin").setCustomValidity(""); return false;
    }
    return true;
  }
  next.addEventListener("click",()=>{if(validateStep()) showStep(step+1);});
  back.addEventListener("click",()=>showStep(step-1));
  form.dataset.wizardReady = "yes";
  form.resetWizard = () => showStep(0);
  showStep(0);
}

function init() {
  initApplicationWizard();
  addPageScrollControls();
  $("app-state").insertAdjacentHTML("beforeend", STATES.map(s => `<option value="${s}">${s}</option>`).join(""));
  updateDeadlineCountdown();
  setInterval(updateDeadlineCountdown, 1000);

  $("nav-login").addEventListener("click", () => showView("login"));
  $("nav-register").addEventListener("click", () => showView("register"));
  $("hero-login").addEventListener("click", () => showView("login"));
  $("hero-register").addEventListener("click", () => showView("register"));
  $("to-register").addEventListener("click", e => { e.preventDefault(); showView("register"); });
  $("to-login").addEventListener("click", e => { e.preventDefault(); showView("login"); });
  if ($("details-back-login")) $("details-back-login").addEventListener("click", () => showView("login"));
  $("brand-home").addEventListener("click", e => { e.preventDefault(); currentUser ? openDashboard() : showView("home"); });
  $("nav-logout").addEventListener("click", logout);
  if ($("dash-logout")) $("dash-logout").addEventListener("click", logout);
  if ($("settings-logout")) $("settings-logout").addEventListener("click", logout);
  $("menu-overview").addEventListener("click", () => setDashboardTab("overview"));
  $("menu-application").addEventListener("click", () => setDashboardTab("application"));
  $("menu-settings").addEventListener("click", () => setDashboardTab("settings"));
  if ($("student-brand-home")) $("student-brand-home").addEventListener("click", e => { e.preventDefault(); setDashboardTab("overview"); });
  $("tracking-copy").addEventListener("click", async () => {
    const value = $("stat-tracking").textContent.trim();
    if (!value || value === "—" || value === "Not available yet") return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else { const field=document.createElement("textarea"); field.value=value; document.body.appendChild(field); field.select(); document.execCommand("copy"); field.remove(); }
      $("tracking-copy").textContent="Copied"; setTimeout(()=>$("tracking-copy").textContent="Copy",1500);
    } catch { showMessage("dashboard-msg", "Copy was unavailable. Please select the tracking ID and copy it."); }
  });
  $("login-form").addEventListener("submit", handleLogin);
  $("register-form").addEventListener("submit", handleRegister);
  $("application-form").addEventListener("submit", handleApplication);
  $("password-form").addEventListener("submit", handlePasswordChange);
  if ($("upload-receipt-btn")) $("upload-receipt-btn").addEventListener("click", handleReceiptUpload);
  if ($("upload-document-btn")) $("upload-document-btn").addEventListener("click", handleDocumentUpload);
  if ($("create-new-application-btn")) $("create-new-application-btn").addEventListener("click", () => {
    clearMessage("details-msg");
    showStudentDetailsForm(currentApplicationRecord);
  });
  if ($("request-withdrawal-btn")) $("request-withdrawal-btn").addEventListener("click", requestStudentWithdrawal);
  $("confirmation-dashboard-btn").addEventListener("click", openStudentDashboard);
  $("privacy-link").addEventListener("click", e => { e.preventDefault(); showView("privacy"); });
  $("privacy-back-home").addEventListener("click", () => showView("home"));

  if (!window.supabase?.createClient) {
    showMessage("login-msg", "Supabase could not load. Check your internet connection and refresh the page."); return;
  }
  supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  supabase.auth.getSession().then(async ({ data, error }) => {
    if (error) console.warn(error.message);
    currentUser = data.session?.user || null;
    setNavigation();
    if (currentUser) await routeSignedInUser(); else showView("home");
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    setNavigation();
  });
}

document.addEventListener("DOMContentLoaded", init);
})();