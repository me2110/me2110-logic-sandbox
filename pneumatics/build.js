// Build pneumatics3d.js: one self-contained script. Usage: node build.js [out]
const fs=require('fs'),z=require('zlib'),p=require('path'),R=f=>fs.readFileSync(p.join(__dirname,f),'utf8');
const data=z.gzipSync(R('parts.json'),{level:9}).toString('base64'),v=R('viewer.js');
const out=v.slice(0,v.indexOf('*/')+2)+`\n(function(){'use strict';\nconst DATA='${data}';\n`+v.slice(v.indexOf('*/')+2)+'\n'+R('views.js')+`\nwindow.Pneumatics3D={mount,views:VIEWS.map(v=>({id:v.id,name:v.name,steps:v.steps.map(s=>({title:s.t,text:[].concat(s.d),spec:s.spec||[],see:s.see||null,quiz:s.quiz||null}))})),bom:BOM};\n})();\n`;
fs.writeFileSync(process.argv[2]??p.join(__dirname,'../src/pneumatics3d.js'),out);console.log('built',(out.length/1024).toFixed(0),'KB');
