#!/bin/sh
# Rebuild index.html. Needs: npm i three esbuild @fontsource/instrument-serif @fontsource/inter  (set MODULES to that node_modules)
set -e
cd "$(dirname "$0")"; M="${MODULES:-../../node_modules}"
NODE_PATH="$M" "$M/.bin/esbuild" src.js --bundle --minify --format=iife --outfile=/tmp/aura.js --log-level=warning
MODULES="$M" node -e '
const f=require("fs"),M=process.env.MODULES,b=p=>f.readFileSync(M+"/@fontsource/"+p).toString("base64");
const face=(n,p,w)=>`@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${b(p)}) format("woff2")}`;
let h=f.readFileSync("template.html","utf8");
h=h.replace("/*FONTS*/",()=>face("Instrument Serif","instrument-serif/files/instrument-serif-latin-400-normal.woff2",400)+face("Inter","inter/files/inter-latin-400-normal.woff2",400)+face("Inter","inter/files/inter-latin-600-normal.woff2",600));
h=h.replace("/*APP*/",()=>f.readFileSync("/tmp/aura.js","utf8").replace(/<\/script/g,"<\\/script"));
f.writeFileSync("index.html",h);console.log("index.html",Math.round(h.length/1024)+" KB")'
