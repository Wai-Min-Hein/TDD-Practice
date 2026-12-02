import express from "express";

export const app = express();

app.use(expresst.json());
app.get("/", (_request, response) => {
  response.json({ isSuccess: true, status: "ok" });
});
