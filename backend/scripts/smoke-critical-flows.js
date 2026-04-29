require("dotenv").config();

const pool = require("../src/db");

const BASE_URL = process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5001}`;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "123456";
const TEST_PASSWORD = "Smoke@123";

const colors = {
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  reset: "\x1b[0m",
};

const state = {
  results: [],
};

async function request(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  return { status: response.status, data };
}

function logPass(name, detail = "") {
  state.results.push({ name, status: "PASS", detail });
  console.log(`${colors.green}PASS${colors.reset} ${name}${detail ? ` - ${detail}` : ""}`);
}

function logFail(name, detail = "") {
  state.results.push({ name, status: "FAIL", detail });
  console.log(`${colors.red}FAIL${colors.reset} ${name}${detail ? ` - ${detail}` : ""}`);
}

function expect(condition, name, detail) {
  if (!condition) {
    throw new Error(`${name}: ${detail}`);
  }
}

async function runStep(name, fn) {
  try {
    const detail = await fn();
    logPass(name, detail);
  } catch (error) {
    logFail(name, error.message);
  }
}

function getListPayload(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.books)) return payload.books;
  if (Array.isArray(payload?.orders)) return payload.orders;
  if (Array.isArray(payload?.reviews)) return payload.reviews;
  if (Array.isArray(payload?.evaluations)) return payload.evaluations;
  if (Array.isArray(payload?.recommendations)) return payload.recommendations;
  return [];
}

async function getBookById(bookId) {
  const [[row]] = await pool.query(
    "SELECT id, title, stock, new_price FROM books WHERE id = ? LIMIT 1",
    [bookId]
  );
  return row || null;
}

async function main() {
  console.log(`${colors.blue}=== Critical Flow Smoke Test ===${colors.reset}`);

  const now = Date.now();
  const users = [
    {
      name: "Smoke User A",
      email: `smoke.a.${now}@local.test`,
      password: TEST_PASSWORD,
      phone: "0903000001",
    },
    {
      name: "Smoke User B",
      email: `smoke.b.${now}@local.test`,
      password: TEST_PASSWORD,
      phone: "0903000002",
    },
    {
      name: "Smoke User C",
      email: `smoke.c.${now}@local.test`,
      password: TEST_PASSWORD,
      phone: "0903000003",
    },
  ];

  const ctx = {
    userTokens: {},
    adminToken: null,
    books: {},
  };

  const booksRes = await request("/api/books");
  const books = getListPayload(booksRes.data);
  const inStockBooks = books.filter((book) => Number(book.stock || 0) > 0);

  if (booksRes.status !== 200 || inStockBooks.length < 4) {
    throw new Error("Need at least 4 in-stock books and a working /api/books endpoint");
  }

  ctx.books.primary = inStockBooks[0];
  ctx.books.secondary = inStockBooks[1];
  ctx.books.review = inStockBooks[2];
  ctx.books.report = inStockBooks[3];

  await runStep("User registration and login", async () => {
    for (const user of users) {
      const register = await request("/api/auth/register", {
        method: "POST",
        body: { name: user.name, email: user.email, password: user.password },
      });
      expect(
        [200, 201].includes(register.status),
        "register",
        `${user.email} -> ${register.status} ${JSON.stringify(register.data)}`
      );

      const login = await request("/api/auth/login", {
        method: "POST",
        body: { email: user.email, password: user.password },
      });
      expect(login.status === 200, "login", `${user.email} -> ${login.status}`);
      ctx.userTokens[user.email] = login.data.token;
    }
    return `created ${users.length} users`;
  });

  await runStep("Admin login", async () => {
    const admin = await request("/api/auth/admin", {
      method: "POST",
      body: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
    });
    expect(admin.status === 200, "admin login", `${admin.status} ${JSON.stringify(admin.data)}`);
    ctx.adminToken = admin.data.token;
    return ADMIN_USERNAME;
  });

  await runStep("Wishlist add/get/remove", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const bookId = ctx.books.primary._id || ctx.books.primary.id;

    const add = await request(`/api/users/wishlist/${bookId}`, {
      method: "POST",
      token: userToken,
    });
    expect(add.status === 200, "wishlist add", JSON.stringify(add.data));

    const listAfterAdd = await request("/api/users/wishlist", { token: userToken });
    const wishlistAfterAdd = getListPayload(listAfterAdd.data);
    expect(
      wishlistAfterAdd.some((item) => Number(item.bookId || item._id || item.id) === Number(bookId)),
      "wishlist get after add",
      JSON.stringify(listAfterAdd.data)
    );

    const remove = await request(`/api/users/wishlist/${bookId}`, {
      method: "DELETE",
      token: userToken,
    });
    expect(remove.status === 200, "wishlist remove", JSON.stringify(remove.data));

    const listAfterRemove = await request("/api/users/wishlist", { token: userToken });
    const wishlistAfterRemove = getListPayload(listAfterRemove.data);
    expect(
      !wishlistAfterRemove.some((item) => Number(item.bookId || item._id || item.id) === Number(bookId)),
      "wishlist removed",
      JSON.stringify(listAfterRemove.data)
    );
    return `book ${bookId}`;
  });

  await runStep("Cart sync and fetch", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const bookId = ctx.books.primary._id || ctx.books.primary.id;
    const sync = await request("/api/cart/sync", {
      method: "POST",
      token: userToken,
      body: {
        items: [{ bookId, quantity: 1, price: Number(ctx.books.primary.newPrice || 0) }],
      },
    });
    expect(sync.status === 200, "cart sync", JSON.stringify(sync.data));

    const cart = await request("/api/cart", { token: userToken });
    expect(
      cart.status === 200 && Array.isArray(cart.data) && cart.data.length === 1,
      "cart fetch",
      JSON.stringify(cart.data)
    );
    return `book ${bookId}`;
  });

  await runStep("Pending COD order create and cart clear", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const user = users[0];
    const bookId = ctx.books.primary._id || ctx.books.primary.id;
    const beforeBook = await getBookById(bookId);

    const order = await request("/api/orders", {
      method: "POST",
      token: userToken,
      body: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: {
          address: "123 Smoke Street",
          city: "HCM",
          state: "HCM",
          country: "VN",
          zipcode: "700000",
        },
        items: [{ bookId, quantity: 1, price: Number(ctx.books.primary.newPrice || 0) }],
        totalPrice: Number(ctx.books.primary.newPrice || 0),
        paymentMethod: "cod",
      },
    });
    expect(order.status === 200, "order create", JSON.stringify(order.data));
    ctx.pendingOrderId = order.data?._id || order.data?.id;

    const cart = await request("/api/cart", { token: userToken });
    expect(Array.isArray(cart.data) && cart.data.length === 0, "cart empty", JSON.stringify(cart.data));

    const afterBook = await getBookById(bookId);
    expect(
      afterBook && beforeBook && Number(afterBook.stock) === Number(beforeBook.stock) - 1,
      "stock decrement",
      `${beforeBook?.stock} -> ${afterBook?.stock}`
    );

    return `order #${ctx.pendingOrderId}`;
  });

  await runStep("Pending order cancel and stock restore", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const bookId = ctx.books.primary._id || ctx.books.primary.id;
    const beforeCancelBook = await getBookById(bookId);

    const cancel = await request(`/api/orders/${ctx.pendingOrderId}/cancel`, {
      method: "PATCH",
      token: userToken,
      body: { cancelReason: "Smoke cancel check" },
    });
    expect(cancel.status === 200, "cancel order", JSON.stringify(cancel.data));
    expect(cancel.data?.order?.status === "cancelled", "cancelled status", JSON.stringify(cancel.data));

    const afterCancelBook = await getBookById(bookId);
    expect(
      afterCancelBook && beforeCancelBook && Number(afterCancelBook.stock) === Number(beforeCancelBook.stock) + 1,
      "stock restored",
      `${beforeCancelBook?.stock} -> ${afterCancelBook?.stock}`
    );
    return `order #${ctx.pendingOrderId}`;
  });

  await runStep("Evaluation blocked before delivery", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const user = users[0];
    const bookId = ctx.books.secondary._id || ctx.books.secondary.id;
    const order = await request("/api/orders", {
      method: "POST",
      token: userToken,
      body: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: {
          address: "123 Smoke Street",
          city: "HCM",
          state: "HCM",
          country: "VN",
          zipcode: "700000",
        },
        items: [{ bookId, quantity: 1, price: Number(ctx.books.secondary.newPrice || 0) }],
        totalPrice: Number(ctx.books.secondary.newPrice || 0),
        paymentMethod: "cod",
      },
    });
    expect(order.status === 200, "evaluation order create", JSON.stringify(order.data));
    ctx.evaluationOrderId = order.data?._id || order.data?.id;

    const evaluation = await request(`/api/orders/${ctx.evaluationOrderId}/evaluate`, {
      method: "POST",
      token: userToken,
      body: {
        deliveryRating: 5,
        packagingRating: 5,
        serviceRating: 5,
        wouldRecommend: true,
        comment: "Should be rejected before delivery",
      },
    });
    expect(
      evaluation.status === 400 && evaluation.data?.code === "NOT_DELIVERED",
      "evaluation blocked",
      JSON.stringify(evaluation.data)
    );
    return `order #${ctx.evaluationOrderId}`;
  });

  await runStep("Admin drives delivery flow to delivered/completed", async () => {
    const adminToken = ctx.adminToken;

    const toConfirmed = await request(`/api/admin/orders/${ctx.evaluationOrderId}`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "confirmed" },
    });
    expect(toConfirmed.status === 200, "status confirmed", JSON.stringify(toConfirmed.data));

    const toDelivered = await request(`/api/admin/orders/${ctx.evaluationOrderId}`, {
      method: "PATCH",
      token: adminToken,
      body: { deliveryStatus: "delivered" },
    });
    expect(toDelivered.status === 200, "delivery delivered", JSON.stringify(toDelivered.data));

    const finalOrder = await request(`/api/admin/orders/${ctx.evaluationOrderId}`, {
      token: adminToken,
    });
    expect(finalOrder.status === 200, "fetch delivered order", JSON.stringify(finalOrder.data));
    expect(
      finalOrder.data?.status === "completed" &&
        finalOrder.data?.paymentStatus === "paid" &&
        finalOrder.data?.delivery?.status === "delivered",
      "final delivery state",
      JSON.stringify(finalOrder.data)
    );

    return `order #${ctx.evaluationOrderId}`;
  });

  await runStep("Evaluation submit, duplicate block, admin reply", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const adminToken = ctx.adminToken;

    const evaluation = await request(`/api/orders/${ctx.evaluationOrderId}/evaluate`, {
      method: "POST",
      token: userToken,
      body: {
        deliveryRating: 5,
        packagingRating: 4,
        serviceRating: 5,
        wouldRecommend: true,
        comment: "Delivery smoke test passed",
      },
    });
    expect(evaluation.status === 201, "evaluation submit", JSON.stringify(evaluation.data));

    const duplicate = await request(`/api/orders/${ctx.evaluationOrderId}/evaluate`, {
      method: "POST",
      token: userToken,
      body: {
        deliveryRating: 5,
        packagingRating: 4,
        serviceRating: 5,
        wouldRecommend: true,
        comment: "Duplicate should fail",
      },
    });
    expect(
      duplicate.status === 400 && duplicate.data?.code === "ALREADY_EVALUATED",
      "duplicate evaluation block",
      JSON.stringify(duplicate.data)
    );

    const adminList = await request("/api/admin/evaluations?limit=20", {
      token: adminToken,
    });
    const evaluations = getListPayload(adminList.data);
    const target = evaluations.find((item) => Number(item.orderId) === Number(ctx.evaluationOrderId));
    expect(target, "evaluation visible to admin", JSON.stringify(adminList.data));

    const reply = await request(`/api/admin/evaluations/${target.id}/reply`, {
      method: "PUT",
      token: adminToken,
      body: { reply: "Thanks for the service feedback." },
    });
    expect(reply.status === 200, "admin evaluation reply", JSON.stringify(reply.data));

    const userView = await request(`/api/orders/${ctx.evaluationOrderId}/evaluation`, {
      token: userToken,
    });
    expect(
      userView.status === 200 && userView.data?.adminReply === "Thanks for the service feedback.",
      "user sees admin reply",
      JSON.stringify(userView.data)
    );

    return `evaluation #${target.id}`;
  });

  await runStep("VNPay order create + payment URL", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const user = users[0];
    const bookId = ctx.books.review._id || ctx.books.review.id;

    const sync = await request("/api/cart/sync", {
      method: "POST",
      token: userToken,
      body: {
        items: [{ bookId, quantity: 1, price: Number(ctx.books.review.newPrice || 0) }],
      },
    });
    expect(sync.status === 200, "vnpay cart sync", JSON.stringify(sync.data));

    const order = await request("/api/orders", {
      method: "POST",
      token: userToken,
      body: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: {
          address: "123 Smoke Street",
          city: "HCM",
          state: "HCM",
          country: "VN",
          zipcode: "700000",
        },
        items: [{ bookId, quantity: 1, price: Number(ctx.books.review.newPrice || 0) }],
        totalPrice: Number(ctx.books.review.newPrice || 0),
        paymentMethod: "vnpay",
      },
    });
    expect(order.status === 200, "vnpay order create", JSON.stringify(order.data));
    const orderId = order.data?._id || order.data?.id;

    const cart = await request("/api/cart", { token: userToken });
    expect(Array.isArray(cart.data) && cart.data.length === 0, "cart cleared after vnpay order", JSON.stringify(cart.data));

    const payment = await request("/api/payments/vnpay/create", {
      method: "POST",
      token: userToken,
      body: { orderId },
    });
    expect(
      payment.status === 200 && payment.data?.paymentUrl,
      "vnpay payment url",
      JSON.stringify(payment.data)
    );
    return `order #${orderId}`;
  });

  await runStep("Review reject -> resubmit -> approve -> public reply", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const adminToken = ctx.adminToken;
    const bookId = ctx.books.report._id || ctx.books.report.id;

    const create = await request(`/api/books/${bookId}/reviews`, {
      method: "POST",
      token: userToken,
      body: {
        userName: users[0].name,
        userEmail: users[0].email,
        rating: 5,
        title: "Smoke moderation review",
        body: "This review will go through reject and resubmit flow.",
      },
    });
    expect(create.status === 201, "submit review", JSON.stringify(create.data));
    ctx.reviewId = create.data?.review?.id;
    expect(ctx.reviewId, "review id", JSON.stringify(create.data));

    const duplicate = await request(`/api/books/${bookId}/reviews`, {
      method: "POST",
      token: userToken,
      body: {
        userName: users[0].name,
        userEmail: users[0].email,
        rating: 5,
        title: "Duplicate review",
        body: "Should be blocked while pending.",
      },
    });
    expect(duplicate.status === 409, "duplicate pending review blocked", JSON.stringify(duplicate.data));

    const reject = await request(`/api/admin/reviews/${ctx.reviewId}/reject`, {
      method: "PATCH",
      token: adminToken,
      body: { reason: "Too short for first submission" },
    });
    expect(reject.status === 200, "reject review", JSON.stringify(reject.data));

    const myReviews = await request("/api/users/my-reviews", { token: userToken });
    const userReviews = getListPayload(myReviews.data);
    const rejected = userReviews.find((item) => Number(item.id) === Number(ctx.reviewId));
    expect(
      rejected && rejected.status === "rejected" && rejected.moderationNote,
      "rejected review visible to user",
      JSON.stringify(myReviews.data)
    );

    const replyRejected = await request(`/api/admin/reviews/${ctx.reviewId}/reply`, {
      method: "PATCH",
      token: adminToken,
      body: { reply: "Should fail on rejected review" },
    });
    expect(replyRejected.status === 409, "reply blocked on rejected", JSON.stringify(replyRejected.data));

    const resubmit = await request(`/api/books/${bookId}/reviews/${ctx.reviewId}/resubmit`, {
      method: "PATCH",
      token: userToken,
      body: {
        userName: users[0].name,
        userEmail: users[0].email,
        rating: 5,
        title: "Smoke moderation review",
        body: "Revised review that should now be approved by admin.",
      },
    });
    expect(resubmit.status === 200, "resubmit review", JSON.stringify(resubmit.data));

    const approve = await request(`/api/admin/reviews/${ctx.reviewId}/approve`, {
      method: "PATCH",
      token: adminToken,
    });
    expect(approve.status === 200, "approve review", JSON.stringify(approve.data));

    const reply = await request(`/api/admin/reviews/${ctx.reviewId}/reply`, {
      method: "PATCH",
      token: adminToken,
      body: { reply: "Public admin reply for approved review." },
    });
    expect(reply.status === 200, "reply published review", JSON.stringify(reply.data));

    const publicReviews = await request(`/api/books/${bookId}/reviews`);
    const publicList = getListPayload(publicReviews.data);
    const published = publicList.find((item) => Number(item.id) === Number(ctx.reviewId));
    expect(
      published && published.adminReply === "Public admin reply for approved review.",
      "public review visible after approval",
      JSON.stringify(publicReviews.data)
    );

    return `review #${ctx.reviewId}`;
  });

  await runStep("Review helpful vote", async () => {
    const voterToken = ctx.userTokens[users[1].email];
    const bookId = ctx.books.report._id || ctx.books.report.id;

    const vote = await request(`/api/books/${bookId}/reviews/${ctx.reviewId}/vote`, {
      method: "POST",
      token: voterToken,
      body: { vote: 1 },
    });
    expect(vote.status === 200, "vote helpful", JSON.stringify(vote.data));

    const publicReviews = await request(`/api/books/${bookId}/reviews`, {
      token: voterToken,
    });
    const publicList = getListPayload(publicReviews.data);
    const review = publicList.find((item) => Number(item.id) === Number(ctx.reviewId));
    expect(
      review && Number(review.helpfulCount || 0) >= 1,
      "helpful count visible",
      JSON.stringify(publicReviews.data)
    );

    return `helpful=${review.helpfulCount}`;
  });

  await runStep("Community reports auto-hide and admin resolve", async () => {
    const bookId = ctx.books.report._id || ctx.books.report.id;
    const firstReport = await request(`/api/books/${bookId}/reviews/${ctx.reviewId}/report`, {
      method: "POST",
      token: ctx.userTokens[users[1].email],
      body: { reason: "spam", detail: "First smoke report" },
    });
    expect(
      firstReport.status === 200 && firstReport.data?.autoHidden === false,
      "first report",
      JSON.stringify(firstReport.data)
    );

    const secondReport = await request(`/api/books/${bookId}/reviews/${ctx.reviewId}/report`, {
      method: "POST",
      token: ctx.userTokens[users[2].email],
      body: { reason: "spam", detail: "Second smoke report" },
    });
    expect(
      secondReport.status === 200 && secondReport.data?.autoHidden === true,
      "second report auto-hide",
      JSON.stringify(secondReport.data)
    );

    const publicReviews = await request(`/api/books/${bookId}/reviews`);
    const publicList = getListPayload(publicReviews.data);
    expect(
      !publicList.some((item) => Number(item.id) === Number(ctx.reviewId)),
      "review hidden from public",
      JSON.stringify(publicReviews.data)
    );

    const reports = await request("/api/admin/reviews/reports?status=pending&limit=100", {
      token: ctx.adminToken,
    });
    const reportList = getListPayload(reports.data).filter(
      (item) => Number(item.reviewId) === Number(ctx.reviewId)
    );
    expect(reportList.length >= 1, "pending reports visible", JSON.stringify(reports.data));

    const resolve = await request(`/api/admin/reviews/reports/${reportList[0].id}`, {
      method: "PATCH",
      token: ctx.adminToken,
      body: { action: "reviewed" },
    });
    expect(resolve.status === 200, "resolve reports", JSON.stringify(resolve.data));

    const reportsAfter = await request("/api/admin/reviews/reports?status=pending&limit=100", {
      token: ctx.adminToken,
    });
    const pendingAfter = getListPayload(reportsAfter.data).filter(
      (item) => Number(item.reviewId) === Number(ctx.reviewId)
    );
    expect(pendingAfter.length === 0, "reports resolved", JSON.stringify(reportsAfter.data));

    const replyBlocked = await request(`/api/admin/reviews/${ctx.reviewId}/reply`, {
      method: "PATCH",
      token: ctx.adminToken,
      body: { reply: "Should fail when hidden" },
    });
    expect(replyBlocked.status === 409, "reply blocked on hidden review", JSON.stringify(replyBlocked.data));

    return `reports resolved for review #${ctx.reviewId}`;
  });

  await runStep("Recommendation endpoints", async () => {
    const userToken = ctx.userTokens[users[0].email];
    const bookId = ctx.books.primary._id || ctx.books.primary.id;

    const itemRecommendations = await request(`/api/books/${bookId}/recommendations`);
    const itemList = getListPayload(itemRecommendations.data);
    expect(
      itemRecommendations.status === 200 && itemList.length > 0,
      "item recommendations",
      JSON.stringify(itemRecommendations.data)
    );

    const userRecommendations = await request("/api/users/recommendations", {
      token: userToken,
    });
    const userList = getListPayload(userRecommendations.data);
    expect(
      userRecommendations.status === 200 && userList.length > 0,
      "user recommendations",
      JSON.stringify(userRecommendations.data)
    );

    return `item=${itemList.length}, user=${userList.length}`;
  });

  const passed = state.results.filter((item) => item.status === "PASS").length;
  const failed = state.results.filter((item) => item.status === "FAIL").length;

  console.log(`\n${colors.blue}=== Summary ===${colors.reset}`);
  console.log(`Total: ${state.results.length} | Passed: ${passed} | Failed: ${failed}`);

  if (failed > 0) {
    console.log(`${colors.yellow}Failures:${colors.reset}`);
    state.results
      .filter((item) => item.status === "FAIL")
      .forEach((item) => console.log(`- ${item.name}: ${item.detail}`));
    process.exitCode = 1;
  }

  await pool.end();
}

main().catch(async (error) => {
  console.error(`${colors.red}Fatal smoke test error:${colors.reset}`, error.message);
  try {
    await pool.end();
  } catch {}
  process.exit(1);
});
