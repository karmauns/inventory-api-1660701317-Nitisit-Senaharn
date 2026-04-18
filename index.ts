import "dotenv/config";
import { Elysia, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { staticPlugin } from "@elysiajs/static";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "./generated/prisma";

const adapter = new PrismaLibSql({
  url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
});

const prisma = new PrismaClient({ adapter });

const app = new Elysia()
  .use(cors())
  .use(staticPlugin({ assets: "public", prefix: "/", indexHTML: true }))
  .use(staticPlugin({ assets: "public", prefix: "/" }))
  .get("/", () => Bun.file("public/index.html"))

  // LAB 1: GET /inventory
  .get(
    "/inventory",
    async ({ query }) => {
      const isLowStock = query.low_stock === "true";
      const products = await prisma.product.findMany({
        where: isLowStock ? { quantity: { lte: 10 } } : undefined,
        orderBy: { name: "asc" },
      });
      return { data: products, count: products.length };
    },
    {
      query: t.Object({
        low_stock: t.Optional(t.String()),
      }),
    }
  )

  // LAB 2: POST /inventory
  .post(
    "/inventory",
    async ({ body }) => {
      const product = await prisma.product.create({
        data: {
          name: body.name,
          sku: body.sku,
          quantity: body.quantity ?? 0,
          zone: body.zone,
        },
      });
      return { message: "เพิ่มสินค้าสำเร็จ", data: product };
    },
    {
      body: t.Object({
        name: t.String({ minLength: 1 }),
        sku: t.String({ minLength: 1 }),
        zone: t.String({ minLength: 1 }),
        quantity: t.Optional(t.Number({ default: 0 })),
      }),
    }
  )

  // LAB 3: PATCH /inventory/:id/adjust
  .patch(
    "/inventory/:id/adjust",
    async ({ params, body, set }) => {
      const product = await prisma.product.findUnique({
        where: { id: params.id },
      });
      if (!product) {
        set.status = 404;
        return { message: "ไม่พบสินค้านี้" };
      }
      const newQuantity = product.quantity + body.change;
      if (newQuantity < 0) {
        set.status = 400;
        return { message: "สต็อกไม่พอ ไม่สามารถเบิกได้" };
      }
      const updated = await prisma.product.update({
        where: { id: params.id },
        data: { quantity: newQuantity },
      });
      return {
        message: `ปรับสต็อกสำเร็จ (${body.change > 0 ? "+" : ""}${body.change})`,
        data: updated,
      };
    },
    {
      params: t.Object({ id: t.String() }),
      body: t.Object({ change: t.Number() }),
    }
  )

  // LAB 4: DELETE /inventory/:id
  .delete(
    "/inventory/:id",
    async ({ params, set }) => {
      const product = await prisma.product.findUnique({
        where: { id: params.id },
      });
      if (!product) {
        set.status = 404;
        return { message: "ไม่พบสินค้านี้" };
      }
      if (product.quantity > 0) {
        set.status = 400;
        return { message: "ไม่สามารถลบสินค้าที่ยังมีอยู่ในสต็อกได้" };
      }
      await prisma.product.delete({ where: { id: params.id } });
      return { message: "ลบสินค้าสำเร็จ" };
    },
    {
      params: t.Object({ id: t.String() }),
    }
  )

  .listen(3000);

console.log("🚀 Server: http://localhost:3000");
