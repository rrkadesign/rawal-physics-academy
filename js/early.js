/* Runs before the page paints: marks it as scripted, so content that fades in
   is hidden only when the script that reveals it is actually running. */
document.documentElement.classList.add("js");
