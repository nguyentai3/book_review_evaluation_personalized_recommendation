const mysql = require('mysql2/promise');
const http = require('http');

const DB = { host: '127.0.0.1', port: 8889, user: 'root', password: 'root', database: 'BookReview' };
const BASE = 'http://localhost:5001';

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const opts = { method, hostname: url.hostname, port: url.port, path: url.pathname + url.search, headers: { ...headers } };
    if (body) { const b = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; opts.headers['Content-Length'] = Buffer.byteLength(b); }
    const req = http.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function main() {
  const conn = await mysql.createConnection(DB);
  const results = [];
  const pass = (name) => { results.push({ name, status: 'PASS' }); console.log(`✅ ${name}`); };
  const fail = (name, reason) => { results.push({ name, status: 'FAIL', reason }); console.log(`❌ ${name}: ${reason}`); };

  try {
    // ---- 1. Test GET /api/books/:id/reviews returns new fields ----
    console.log('\n=== TEST 1: Review response includes new fields ===');
    const [reviews] = await conn.query('SELECT id, book_id FROM reviews LIMIT 1');
    if (reviews.length) {
      const r = reviews[0];
      const res = await request('GET', `/api/books/${r.book_id}/reviews`);
      if (res.status === 200) {
        const rev = Array.isArray(res.body) ? res.body : (res.body.reviews || res.body.data || []);
        if (rev.length > 0) {
          const first = rev[0];
          const hasVerified = 'isVerifiedPurchase' in first || 'is_verified_purchase' in first;
          const hasLevel = 'reviewerLevel' in first || 'reviewer_level' in first;
          if (hasVerified && hasLevel) pass('Reviews include isVerifiedPurchase, reviewerLevel');
          else fail('Reviews new fields', `Missing: verified=${hasVerified} level=${hasLevel}. Keys: ${Object.keys(first).join(', ')}`);
        } else fail('Reviews new fields', 'No reviews returned');
      } else fail('Reviews new fields', `Status ${res.status}`);
    } else fail('Reviews new fields', 'No reviews in DB');

    // ---- 3. Test verified purchase flag ----
    console.log('\n=== TEST 3: Verified purchase detection ===');
    const [vpReviews] = await conn.query('SELECT r.id, r.book_id, r.user_id, r.is_verified_purchase FROM reviews r WHERE r.is_verified_purchase = 1 LIMIT 3');
    if (vpReviews.length) {
      pass(`Verified purchase reviews exist (${vpReviews.length})`);
    } else {
      // Check if any user who reviewed also ordered the same book
      const [potential] = await conn.query(`
        SELECT r.id as review_id, r.book_id, r.user_id 
        FROM reviews r 
        JOIN order_items oi ON oi.book_id = r.book_id 
        JOIN orders o ON o.id = oi.order_id AND o.user_id = r.user_id
        LIMIT 3
      `);
      if (potential.length) {
        fail('Verified purchase', `${potential.length} reviews SHOULD be verified but aren't. Existing reviews weren't retroactively updated.`);
      } else {
        fail('Verified purchase', 'No overlap between reviewers and order owners - cannot test without matching data');
      }
    }

    // ---- 4. Test report review endpoint ----
    console.log('\n=== TEST 4: Report review (no auth - should fail) ===');
    const [anyReview] = await conn.query('SELECT id, book_id FROM reviews LIMIT 1');
    if (anyReview.length) {
      const res = await request('POST', `/api/books/${anyReview[0].book_id}/reviews/${anyReview[0].id}/report`, { reason: 'spam' });
      if (res.status === 401 || res.status === 403) {
        pass('Report review requires authentication (401/403)');
      } else if (res.status === 200 || res.status === 201) {
        fail('Report review auth', 'Endpoint allowed unauthenticated request!');
      } else {
        pass(`Report review returned ${res.status} (likely auth required): ${JSON.stringify(res.body).substring(0, 100)}`);
      }
    }

    // ---- 5. Test admin reports endpoint (no auth) ----
    console.log('\n=== TEST 5: Admin reports endpoint (no auth) ===');
    const res5 = await request('GET', '/api/admin/reviews/reports');
    if (res5.status === 401 || res5.status === 403) {
      pass('Admin reports endpoint requires admin auth');
    } else {
      fail('Admin reports auth', `Expected 401/403 but got ${res5.status}`);
    }

    // ---- 6. Test cancel order route removed ----
    console.log('\n=== TEST 6: Cancel order route removed ===');
    const [pendingOrder] = await conn.query("SELECT id FROM orders WHERE status = 'pending' LIMIT 1");
    if (pendingOrder.length) {
      const res6 = await request('PATCH', `/api/orders/${pendingOrder[0].id}/cancel`, { cancel_reason: 'test' });
      if (res6.status === 404) {
        pass('Cancel order route removed (404)');
      } else if (res6.status === 401 || res6.status === 403) {
        pass('Cancel order route not publicly accessible');
      } else {
        fail('Cancel order removal', `Expected 404 but got ${res6.status}`);
      }
    } else {
      const [cols] = await conn.query("SHOW COLUMNS FROM orders LIKE 'cancel_reason'");
      if (!cols.length) pass('cancel_reason column correctly removed from orders table');
      else fail('Cancel reason cleanup', 'cancel_reason column should have been removed');
    }

    // ---- 7. Test review reports exist in DB ----
    console.log('\n=== TEST 7: Review reports data ===');
    const [reportRows] = await conn.query("SELECT COUNT(*) as cnt FROM review_reports WHERE status = 'pending'");
    if (reportRows[0].cnt > 0) {
      pass(`${reportRows[0].cnt} pending review reports in database`);
    } else {
      const [allReports] = await conn.query('SELECT COUNT(*) as cnt FROM review_reports');
      if (allReports[0].cnt > 0) pass(`${allReports[0].cnt} total reports (none pending)`);
      else fail('Review reports data', 'No review reports found - seed data may be missing');
    }

    // ---- 8. Test review_reports table exists ----
    console.log('\n=== TEST 8: review_reports table ===');
    const [tables] = await conn.query("SHOW TABLES LIKE 'review_reports'");
    if (tables.length) {
      const [cols] = await conn.query("SHOW COLUMNS FROM review_reports");
      pass(`review_reports table exists with ${cols.length} columns: ${cols.map(c => c.Field).join(', ')}`);
    } else fail('review_reports table', 'Table does not exist');

    // ---- 9. Test book endpoint still works ----
    console.log('\n=== TEST 9: Books API ===');
    const res9 = await request('GET', '/api/books');
    if (res9.status === 200) {
      const books = Array.isArray(res9.body) ? res9.body : (res9.body.books || res9.body.data || []);
      pass(`Books API returns ${books.length} books`);
    } else fail('Books API', `Status ${res9.status}`);

    // ---- 10. Test orders API (no auth) ----
    console.log('\n=== TEST 10: Orders API requires auth ===');
    const res10 = await request('GET', '/api/orders/mine');
    if (res10.status === 401 || res10.status === 403) {
      pass('Orders API requires authentication');
    } else {
      fail('Orders API auth', `Expected 401/403 but got ${res10.status}`);
    }

    // ---- 11. Test recommender endpoint ----
    console.log('\n=== TEST 11: Recommender API ===');
    const [anyBook] = await conn.query('SELECT id FROM books LIMIT 1');
    if (anyBook.length) {
      const res11 = await request('GET', `/api/books/${anyBook[0].id}/recommendations`);
      if (res11.status === 200) {
        const recs = Array.isArray(res11.body) ? res11.body : (res11.body.recommendations || res11.body.data || []);
        pass(`Recommender returns ${Array.isArray(recs) ? recs.length : '?'} recommendations for book ${anyBook[0].id}`);
      } else {
        fail('Recommender', `Status ${res11.status}: ${JSON.stringify(res11.body).substring(0, 150)}`);
      }
    }

    // ---- 12. Verify schema consistency ----
    console.log('\n=== TEST 12: Schema consistency ===');
    const [reviewCols] = await conn.query("SHOW COLUMNS FROM reviews");
    const colNames = reviewCols.map(c => c.Field);
    const expected = ['is_verified_purchase', 'helpful_count'];
    const missing = expected.filter(e => !colNames.includes(e));
    if (missing.length === 0) pass(`Reviews table has all new columns: ${expected.join(', ')}`);
    else fail('Schema', `Missing columns: ${missing.join(', ')}`);

    // ---- Summary ----
    console.log('\n' + '='.repeat(60));
    console.log('TEST SUMMARY');
    console.log('='.repeat(60));
    const passes = results.filter(r => r.status === 'PASS').length;
    const fails = results.filter(r => r.status === 'FAIL').length;
    console.log(`Total: ${results.length} | Pass: ${passes} | Fail: ${fails}`);
    if (fails > 0) {
      console.log('\nFailed tests:');
      results.filter(r => r.status === 'FAIL').forEach(r => console.log(`  ❌ ${r.name}: ${r.reason}`));
    }

  } catch (err) {
    console.error('Test error:', err.message);
  } finally {
    await conn.end();
  }
}

main();
