/**
 * Shared sidebar contract for authenticated and public navigation.
 * Dashboard remains the canonical visual reference.
 */
export function applySharedSidebar(sidebar, { ariaLabel = "Main navigation" } = {}) {
  if (!sidebar) return null;
  sidebar.classList.add("sidebar-panel", "dashboard-sidebar");
  sidebar.setAttribute("aria-label", ariaLabel);
  const nav = sidebar.querySelector("nav");
  if (nav) {
    nav.classList.add("sidebar-nav");
    nav.setAttribute("aria-label", ariaLabel);
    const current = location.pathname.split("/").pop() || "index.html";
    nav.querySelectorAll("a[href]").forEach(link => {
      const href = (link.getAttribute("href") || "").split("#")[0];
      if (href === current) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }
  const footer = sidebar.querySelector(".sidebar-footer");
  if (footer) {
    footer.classList.add("sidebar-footer");
    const utilities = footer.querySelector(".sidebar-utility-grid");
    if (utilities) utilities.classList.add("sidebar-utility-grid");
  }
  sidebar.querySelectorAll(".sidebar-head").forEach(node => node.classList.add("sidebar-head"));
  sidebar.querySelectorAll(".sidebar-brand").forEach(node => node.classList.add("sidebar-brand"));
  return sidebar;
}
