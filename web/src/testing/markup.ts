/* The markup of the real page, for tests. It has to be there before a module of the page loads: they look for their places in it. */
import page from "../../m.html?raw";

document.body.innerHTML = page.replace(/^[^]*<body>|<\/body>[^]*$|<script[^]*?<\/script>/g, "");
HTMLCanvasElement.prototype.getContext = () => null; // no graphics card, and nothing to draw a figure on
