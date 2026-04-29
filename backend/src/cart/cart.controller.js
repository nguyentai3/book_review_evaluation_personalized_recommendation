const pool = require("../db");

const AppError = require("../utils/AppError");

const getCart = async (req, res, next) => {
  try {
    const { email } = req.authUser;
    
    const [users] = await pool.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
    if (!users.length) {
      return res.status(200).json([]); 
    }
    const userId = users[0].id;

    await pool.query("INSERT IGNORE INTO carts (user_id) VALUES (?)", [userId]);
    
    const [carts] = await pool.query("SELECT id FROM carts WHERE user_id = ? LIMIT 1", [userId]);
    const cartId = carts[0].id;

    const [items] = await pool.query(
      `SELECT ci.quantity, b.*
       FROM cart_items ci
       JOIN books b ON ci.book_id = b.id
       WHERE ci.cart_id = ?`,
      [cartId]
    );

    const mappedItems = items.map(row => ({
      _id: row.id,
      title: row.title,
      description: row.description,
      author: row.author || "",
      category: row.category,
      trending: Boolean(row.trending),
      coverImage: row.cover_image,
      newPrice: row.new_price,
      stock: row.stock,
      quantity: row.quantity
    }));

    res.status(200).json(mappedItems);
  } catch (error) {
    next(error);
  }
};

const syncCart = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { email } = req.authUser;
    const { items } = req.body; 
    
    await connection.beginTransaction();

    const [users] = await connection.query("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
    if (!users.length) {
      await connection.rollback();
      return res.status(404).json({ message: "User not found" });
    }
    const userId = users[0].id;

    await connection.query("INSERT IGNORE INTO carts (user_id) VALUES (?)", [userId]);
    const [carts] = await connection.query("SELECT id FROM carts WHERE user_id = ? LIMIT 1", [userId]);
    const cartId = carts[0].id;

    await connection.query("DELETE FROM cart_items WHERE cart_id = ?", [cartId]);

    if (items && items.length > 0) {
      const values = items.map(item => [cartId, item._id || item.bookId || item.id, item.quantity || 1]);
      await connection.query("INSERT INTO cart_items (cart_id, book_id, quantity) VALUES ?", [values]);
    }

    await connection.commit();
    res.status(200).json({ message: "Cart synced successfully" });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
};

module.exports = {
  getCart,
  syncCart
};
