// Navigation, scroll behaviour, reveals, project filters, stat counters and
// the contact form. Theme switching lives in theme.js, GitHub stats in github.js,
// and the AI assistant in chatbot.js.

const navbar = document.getElementById("navbar");
const hamburger = document.getElementById("hamburger");
const navLinks = document.querySelector(".nav-links");
const scrollProgress = document.getElementById("scroll-progress");
const backToTop = document.getElementById("back-to-top");

function updateScrollUI() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;

    if (scrollProgress) scrollProgress.style.width = `${progress}%`;
    if (navbar) navbar.classList.toggle("scrolled", scrollTop > 12);
    if (backToTop) backToTop.classList.toggle("show", scrollTop > 360);
}

window.addEventListener("scroll", updateScrollUI, { passive: true });
window.addEventListener("resize", updateScrollUI);
updateScrollUI();

if (backToTop) {
    backToTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}

function closeMenu() {
    if (!hamburger || !navLinks) return;
    navLinks.classList.remove("active");
    hamburger.classList.remove("active");
    hamburger.setAttribute("aria-expanded", "false");
    if (navbar) navbar.classList.remove("menu-open");
}

function openMenu() {
    if (!hamburger || !navLinks) return;
    navLinks.classList.add("active");
    hamburger.classList.add("active");
    hamburger.setAttribute("aria-expanded", "true");
    if (navbar) navbar.classList.add("menu-open");
}

if (hamburger && navLinks) {
    hamburger.addEventListener("click", () => {
        const isOpen = navLinks.classList.contains("active");
        if (isOpen) closeMenu();
        else openMenu();
    });

    navLinks.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", closeMenu);
    });

    document.addEventListener("click", (event) => {
        if (!navLinks.classList.contains("active")) return;
        if (hamburger.contains(event.target) || navLinks.contains(event.target)) return;
        closeMenu();
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && navLinks.classList.contains("active")) {
            closeMenu();
            hamburger.focus();
        }
    });
}

/* --------------------------------------------------------------------------
   Scroll reveals
   -------------------------------------------------------------------------- */

const fadeSections = document.querySelectorAll(".fade-section");
const revealTargets = [];
const revealObserver =
    "IntersectionObserver" in window
        ? new IntersectionObserver(
              (entries) => {
                  entries.forEach((entry) => {
                      if (!entry.isIntersecting) return;
                      entry.target.classList.add("in-view");
                      revealObserver.unobserve(entry.target);
                  });
              },
              { threshold: 0.12, rootMargin: "0px 0px -36px 0px" }
          )
        : null;

if ("IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("visible");
                    sectionObserver.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
    );
    fadeSections.forEach((section) => sectionObserver.observe(section));
} else {
    fadeSections.forEach((section) => section.classList.add("visible"));
}

function setupReveal(itemSelector, groupSelector) {
    document.querySelectorAll(groupSelector).forEach((group) => {
        group.querySelectorAll(itemSelector).forEach((element, index) => {
            element.classList.add("reveal-item");
            element.style.setProperty("--stagger-index", index % 6);
            if (revealObserver) {
                revealObserver.observe(element);
            } else {
                element.classList.add("in-view");
            }
        });
    });
}

setupReveal(".project-card", ".projects-grid");
setupReveal(".timeline-item", ".timeline");
setupReveal(".skills-category", ".skills-categories");
setupReveal(".stat-card", ".stats-grid");
setupReveal(".service-list li", ".service-list");

/* --------------------------------------------------------------------------
   Project category filters
   -------------------------------------------------------------------------- */

const filterButtons = document.querySelectorAll(".filter-btn");
const projectCards = document.querySelectorAll("#local-projects .project-card");

filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
        filterButtons.forEach((btn) => {
            btn.classList.remove("active");
            btn.setAttribute("aria-pressed", "false");
        });
        button.classList.add("active");
        button.setAttribute("aria-pressed", "true");

        const filter = button.dataset.filter;
        projectCards.forEach((card) => {
            const shouldShow = filter === "all" || card.dataset.category === filter;
            card.hidden = !shouldShow;
        });
        updateScrollUI();
    });
});

/* --------------------------------------------------------------------------
   Stat count-up
   -------------------------------------------------------------------------- */

function animateStatNumber(element) {
    const target = parseInt(element.dataset.count, 10) || 0;
    const suffix = element.dataset.suffix || "";
    const duration = 1300;
    const start = performance.now();

    function tick(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        element.textContent = Math.round(eased * target) + suffix;
        if (progress < 1) requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
}

window.animateStatNumber = animateStatNumber;

if ("IntersectionObserver" in window) {
    const statObserver = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                animateStatNumber(entry.target);
                statObserver.unobserve(entry.target);
            });
        },
        { threshold: 0.45 }
    );
    document.querySelectorAll(".stat-number").forEach((el) => statObserver.observe(el));
} else {
    document.querySelectorAll(".stat-number").forEach((el) => animateStatNumber(el));
}

/* --------------------------------------------------------------------------
   Contact form
   -------------------------------------------------------------------------- */

const contactForm = document.getElementById("contact-form");

if (contactForm) {
    contactForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const formStatus = document.getElementById("form-status");
        const submitBtn = this.querySelector("button[type='submit']");
        const label = submitBtn ? submitBtn.querySelector(".btn-label") : null;
        const originalLabel = label ? label.textContent : submitBtn ? submitBtn.textContent : "Send message";
        const formData = new FormData(this);

        if (label) label.textContent = "Sending...";
        else if (submitBtn) submitBtn.textContent = "Sending...";
        if (submitBtn) submitBtn.disabled = true;
        if (formStatus) {
            formStatus.textContent = "";
            formStatus.removeAttribute("data-state");
        }

        try {
            const res = await fetch(`${API_BASE_URL}/.netlify/functions/contact`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: formData.get("name"),
                    email: formData.get("email"),
                    message: formData.get("message")
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to send message.");

            if (formStatus) {
                formStatus.textContent = "Message sent. I'll get back to you soon.";
                formStatus.dataset.state = "success";
            }
            this.reset();
        } catch (error) {
            console.error("Contact form error:", error);
            if (formStatus) {
                formStatus.textContent = error.message || "Message failed. Please try again.";
                formStatus.dataset.state = "error";
            }
        } finally {
            if (label) label.textContent = originalLabel;
            else if (submitBtn) submitBtn.textContent = originalLabel;
            if (submitBtn) submitBtn.disabled = false;
        }
    });
}
