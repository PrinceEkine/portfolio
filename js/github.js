// GitHub is an additional discovery destination, not a repository listing.
// The featured project cards are manually curated in index.html; this script
// only fills in live profile stats for the stats card and GitHub CTA.

const statReposEl = document.getElementById("stat-repos");
const followersEl = document.getElementById("github-followers");

fetch("https://api.github.com/users/PrinceEkine")
    .then((res) => {
        if (!res.ok) throw new Error("GitHub API " + res.status);
        return res.json();
    })
    .then((user) => {
        if (statReposEl && typeof user.public_repos === "number") {
            statReposEl.dataset.count = user.public_repos;
            if (window.animateStatNumber) window.animateStatNumber(statReposEl);
        }
        if (followersEl && typeof user.followers === "number") {
            followersEl.textContent = `${user.followers.toLocaleString()} followers on GitHub`;
        }
    })
    .catch(() => {
        // Showing a wrong/zero count is worse than hiding the card.
        if (statReposEl) {
            const card = statReposEl.closest(".stat-card");
            if (card) card.style.display = "none";
        }
        if (followersEl) followersEl.textContent = "";
    });
