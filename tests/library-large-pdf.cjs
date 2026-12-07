const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { chromium } = require(process.env.LIBRARY_PLAYWRIGHT_PATH || "playwright-core");
const base = "http://127.0.0.1:23215";
const fileURL = "http://127.0.0.1:23214/book.pdf";
const external = "https://pdf-review.example/book.pdf";
const zeros = Buffer.alloc(32 * 1024);
const padding = 110 * 1024 * 1024;
const pages = 600;

let prefix = "%PDF-1.5\n";
const offsets = [0];
const obj = content => { offsets.push(Buffer.byteLength(prefix)); prefix += offsets.length - 1 + " 0 obj\n" + content + "\nendobj\n"; };
obj("<< /Type /Catalog /Pages 2 0 R >>");
obj("<< /Type /Pages /Count " + pages + " /Kids [" + Array.from({length:pages}, (_,i) => (i+4) + " 0 R").join(" ") + "] >>");
const paint = "0 0 0 rg 10 10 80 40 re f\n";
obj("<< /Length " + paint.length + " >>\nstream\n" + paint + "endstream");
for(let i=0;i<pages;i++)obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents 3 0 R >>");
offsets.push(Buffer.byteLength(prefix));
prefix += (offsets.length - 1) + " 0 obj\n<< /Length " + padding + " >>\nstream\n";
const gapEnd = Buffer.byteLength(prefix) + padding;
const unused = "\nendstream\nendobj\n";
const xref = "xref\n0 " + offsets.length + "\n0000000000 65535 f \n" + offsets.slice(1)
  .map(x=>String(x).padStart(10,"0") + " 00000 n \n").join("");
const suffix = Buffer.from(unused + xref + "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + (gapEnd + unused.length) + "\n%%EOF\n");
const start = Buffer.from(prefix);
const total = gapEnd + suffix.length;
const evidence = [];
let failOnce = true;
let offerRanges = true;

const now = new Date().toISOString();
const approvedWork = external => ({
  id: "qa-reader", slug: "qa-reader", status: "approved", category: "Historical Manuscript",
  title_english: "Reader integration PDF fixture", title_gurmukhi: "", author: "Emulator fixture",
  source_url: external, source_kind: "printed_edition", licensing_status: "public_domain",
  editions: [{ id: "primary", label: "Reader integration edition", source_url: external,
    source_kind: "printed_edition", licensing_status: "public_domain",
    rights: { source_url: external, evidence_url: "https://example.org/qa-grant", evidence_note: "Test-fixture-only approved rights evidence.",
      reviewed_by_uid: "catalogue-review", reviewed_at: now, expires_at: new Date(Date.now()+3600000).toISOString(),
      permissions: { read: true, render: true, modify: false } } }],
  chapters: [], created_at: now, updated_at: now,
});

const file = http.createServer(async(request,response) => {
  if (failOnce && request.method === "GET") {
    failOnce = false;
    return response.writeHead(503, { "Access-Control-Allow-Origin": "*" }).end("Temporary fixture failure");
  }
  const range = request.headers.range || null;
  const m = range && /^bytes=(\d+)-(\d+)?$/.exec(range);
  let i = m ? Number(m[1]) : 0;
  const end = m?.[2] ? Math.min(total, Number(m[2])+1) : total;
  const row = { method: request.method, range, sent: 0 };
  evidence.push(row);
  response.setHeader("Access-Control-Allow-Origin","*");
  response.setHeader("Access-Control-Allow-Headers","Range");
  response.setHeader("Access-Control-Expose-Headers","Accept-Ranges, Content-Range, Content-Length");
  response.setHeader("Accept-Ranges", offerRanges ? "bytes" : "none");
  response.setHeader("Content-Type","application/pdf");
  response.setHeader("Content-Length",end-i);
  if(request.method==="OPTIONS")return response.writeHead(204).end();
  if(m)response.setHeader("Content-Range",`bytes ${i}-${end-1}/${total}`);
  response.statusCode=m?206:200;
  if(request.method==="HEAD")return response.end();
  while(i<end&&!response.destroyed){
    const chunk=i<start.length?start.subarray(i,Math.min(end,start.length))
      : i>=gapEnd?suffix.subarray(i-gapEnd,end-gapEnd)
      :zeros.subarray(0,Math.min(zeros.length,end-i,gapEnd-i));
    i+=chunk.length;
    row.sent+=chunk.length;
    if(!response.write(chunk)) await new Promise(resolve=>{
      const done=()=>{response.off("drain",done);response.off("close",done);resolve()};
      response.once("drain",done);response.once("close",done);
    });
    await new Promise(r=>setTimeout(r,m ? 38 : 78));
  }
  response.end();
});
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: "23215" },
  stdio: "ignore",
});
(async()=>{
  await new Promise(resolve=>file.listen(23214,"127.0.0.1",resolve));
  let ready=false;
  for(let i=0;i<40;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(3000)})).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,350))}
  assert.ok(ready);
  const browser=await chromium.launch({channel:process.env.LIBRARY_BROWSER_CHANNEL || "msedge"});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await page.route("**/api/library/qa-reader", route => route.fulfill({ json: { ok:true, work: approvedWork(external) } }));
    await page.route(external,route=>route.fulfill({status:302,headers:{location:fileURL,"Access-Control-Allow-Origin":"*"}}));
    await page.goto(base+"/granths/read/qa-reader?mode=pdfjs&page=590",{waitUntil:"domcontentloaded"});
    await page.getByRole("button", { name: "Retry Range Stream" }).waitFor({ timeout: 22000 });
    const begin = Date.now();
    await page.getByRole("button", { name: "Retry Range Stream" }).click();
    await page.waitForFunction(()=>[...document.querySelectorAll("canvas")].some(c=>{
      if (c.width < 2 || c.height < 2) return false;
      const px = c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      for (let i=0;i<px.length;i+=64) if (px[i]<15 && px[i+3]>250) return true;
      return false;
    }),null,{timeout:44000});
    const elapsed_ms = Date.now()-begin;
    const read = range => evidence.filter(x=>Boolean(x.range)===range).reduce((sum,row)=>sum+row.sent,0);
    const rangeBytes=read(true), fullBytes=read(false);
    assert.ok(rangeBytes > 0);
    assert.ok(rangeBytes + fullBytes < total / 8, "Browser used over 12.5% of the PDF before painting");
    console.log(JSON.stringify({ pages,total,rangeRequests:evidence.filter(x=>x.range).length, fullBytes, rangeBytes, elapsed_ms,
      viewport:"390x844 mobile", initial503Recovered:true }));
    offerRanges = false;
    const next = await browser.newPage({ viewport: {width: 390, height: 844} });
    await next.route("**/api/library/qa-reader", route => route.fulfill({ json: { ok:true, work: approvedWork(external) } }));
    await next.route(external, route => route.fulfill({ status: 302, headers: { location: fileURL, "Access-Control-Allow-Origin":"*" } }));
    const count = evidence.filter(req => req.method === "GET").length;
    await next.goto(base + "/granths/read/qa-reader?mode=pdfjs", { waitUntil: "domcontentloaded" });
    await next.getByText("This large PDF’s host does not expose byte-range access.", { exact:false }).waitFor();
    assert.equal(evidence.filter(req => req.method === "GET").length, count);
    console.log("Large PDF without range support fell back before any PDF GET.");
    await next.close();
    await page.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e.message,JSON.stringify({ total, requests:evidence.length,
  fullBytes:evidence.filter(x=>!x.range).reduce((sum,item)=>sum+item.sent,0) }));process.exitCode=1}).finally(()=>{file.close();server.kill()});
