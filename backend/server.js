import express from "express";

import { checkAuthHandler, requireEditToken, warnIfTokenUnconfigured } from "./auth.js";
import camerasRouter from "./routes/cameras.js";
import filmTypesRouter from "./routes/filmTypes.js";
import rollsRouter from "./routes/rolls.js";

const app = express();

warnIfTokenUnconfigured();

app.use(express.json());

app.get("/auth/check", checkAuthHandler);
app.use(requireEditToken);

app.use("/cameras", camerasRouter);
app.use("/film-types", filmTypesRouter);
app.use("/rolls", rollsRouter);

app.listen(3000, () => {
  console.log("Backend running on http://localhost:3000");
});
