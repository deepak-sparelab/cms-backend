const express = require("express");
const { permit, documentKind } = require("./http");

module.exports = function contentRoutes(content) {
  const router = express.Router();

  router.get("/home/template", permit("content.read"), content.template);
  router.get("/home", permit("content.read"), content.home);
  router.get("/pages", permit("content.read"), content.list);
  router.post("/pages", permit("content.create"), content.create);
  router.patch("/pages/:id", documentKind("page"), permit("content.edit"), content.edit);
  router.delete("/pages/:id", documentKind("page"), permit("content.archive"), content.archive);

  for (const kind of ["page", "navigation", "settings"]) {
    const path = kind === "page" ? "/pages/:id" : "/" + kind;
    const read = permit(kind === "settings" ? "settings.read" : "content.read");
    const edit = permit(kind === "settings" ? "settings.edit" : "content.edit");

    router.use(path, documentKind(kind), read);
    router.get(path, content.get);
    router.get(path + "/draft", content.draft);
    router.get(path + "/preview", content.draft);
    router.put(path + "/draft", edit, content.save);
    router.get(path + "/versions", content.versions);
    router.get(path + "/versions/:versionId", content.version);
    router.post(path + "/submit", permit("content.submit"), content.review("submit"));
    router.post(path + "/approve", permit("content.review"), content.review("approve"));
    router.post(path + "/reject", permit("content.review"), content.review("reject"));
    for (const action of ["publish", "unpublish", "rollback"]) {
      router.post(path + "/" + action, permit("content." + action), content.publication(action));
    }
  }
  return router;
};
