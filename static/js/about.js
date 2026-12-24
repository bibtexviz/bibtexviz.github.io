document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById("copyrightYear").textContent = new Date().getFullYear();

    const container = document.getElementById("aboutContent");

    try {
        const response = await fetch("static/html/about.html");

        if (!response.ok) {
            throw new Error(`HTTP error: ${response.status}`);
        }

        container.innerHTML = await response.text();

    } catch (error) {
        console.error("Error loading About / Help:", error);
        container.innerHTML = `
            <div class="alert alert-danger">
                Unable to load the help documentation.
            </div>
        `;
    }
});