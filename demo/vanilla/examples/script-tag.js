const markup = document.getElementById("markup");
const properties = document.getElementById("properties");
const output = document.getElementById("output");

// "<\/script>" is "</script>": the backslash is needed only when this code is in a <script> of an html page,
// where the parser of the browser would end the script at the closing tag. Not needed in a .js file.
properties.original = `<p>one</p>
<script>console.log(1);<\/script>`;

properties.modified = `<p>two</p>
<script>console.log(2);<\/script>`;

// both editors hold the same texts
output.textContent = `the same texts: ${markup.original === properties.original && markup.modified === properties.modified}

${markup.modified}`;
