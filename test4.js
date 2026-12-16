import fs from "fs";

async function test() {
  const formData = new FormData();
  formData.append("file", new Blob(["hello"], { type: "text/plain" }), "test.txt");
  
  const res = await fetch("http://localhost:3000/api/parse-file", {
    method: "POST",
    body: formData
  });
  console.log(res.status, await res.text());
}
test();
