from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.core.security import hash_password  # noqa: E402
from app.db.database import Base, SessionLocal, engine  # noqa: E402
from app.db.models import (  # noqa: E402
    Message,
    Notification,
    Order,
    OrderItem,
    OrderStatus,
    Product,
    ProductCondition,
    Review,
    User,
    UserRole,
)
from models.predictor import ml_predictor  # noqa: E402


CAT_HOME = "Home & Living"
CAT_SPORTS = "Sports & Outdoors"

SAMPLE_PRODUCTS = [
    ("Noise-Cancelling Wireless Headphones", "Over-ear ANC headphones with 35h battery life and USB-C fast charging.", "Electronics", ProductCondition.NEW, "premium", 249.99, 18, "wireless,audio,anc,headphones", "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600"),
    ("UltraBook Pro 14 Laptop", "Lightweight 14-inch aluminum laptop with 16GB RAM and 512GB NVMe SSD.", "Electronics", ProductCondition.LIKE_NEW, "premium", 1199.00, 6, "laptop,work,ssd,pro", "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600"),
    ("4K Smart Action Camera", "Waterproof 4K60 action camera with stabilization and dual screens.", "Electronics", ProductCondition.NEW, "standard", 199.50, 15, "camera,4k,travel,video", "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=600"),
    ("Mechanical Tactile Keyboard", "Compact 75% wireless mechanical keyboard with hot-swappable switches.", "Electronics", ProductCondition.NEW, "standard", 115.00, 22, "keyboard,wireless,desk,gaming", "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600"),
    ("Minimalist Leather Jacket", "Full-grain genuine leather biker jacket with tailored modern fit.", "Fashion", ProductCondition.NEW, "premium", 289.00, 9, "leather,jacket,fashion,outerwear", "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600"),
    ("Everyday Canvas Sneakers", "Breathable organic cotton sneakers with cushioned rubber sole.", "Fashion", ProductCondition.NEW, "standard", 68.00, 40, "sneakers,shoes,cotton,casual", "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600"),
    ("Classic Denim Overshirt", "Heavyweight washed denim overshirt suitable for layering.", "Fashion", ProductCondition.LIKE_NEW, "budget", 42.00, 25, "denim,shirt,casual,layering", "https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=600"),
    ("Ergonomic Mesh Office Chair", "Adjustable lumbar support, breathable mesh back, and 3D armrests.", CAT_HOME, ProductCondition.NEW, "premium", 349.00, 12, "chair,ergonomic,desk,office", "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=600"),
    ("Barista Espresso Machine", "15-bar stainless steel espresso maker with built-in steam wand.", CAT_HOME, ProductCondition.NEW, "premium", 429.00, 7, "espresso,coffee,kitchen,barista", "https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?w=600"),
    ("Warm LED Desk Lamp", "Dimmable minimalist aluminum desk lamp with USB charging port.", CAT_HOME, ProductCondition.NEW, "budget", 39.00, 35, "lamp,led,desk,minimal", "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=600"),
    ("Handcrafted Ceramic Pour-Over Set", "Matte stoneware coffee dripper and matching carafe.", CAT_HOME, ProductCondition.NEW, "standard", 54.00, 20, "ceramic,coffee,kitchen,handmade", "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600"),
    ("Carbon Trail Running Shoes", "Lightweight trail runners with Vibram grip and carbon plate.", CAT_SPORTS, ProductCondition.NEW, "premium", 165.00, 14, "running,trail,shoes,carbon", "https://images.unsplash.com/photo-1539185441755-769473a23570?w=600"),
    ("Eco-Grip Cork Yoga Mat", "Non-slip natural cork and rubber yoga mat with carrying strap.", CAT_SPORTS, ProductCondition.NEW, "standard", 62.00, 30, "yoga,fitness,mat,eco", "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600"),
    ("Ultralight 2-Person Camping Tent", "Weatherproofripstop nylon tent with aluminum poles.", CAT_SPORTS, ProductCondition.GOOD, "standard", 145.00, 5, "camping,tent,outdoor,hiking", "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=600"),
    ("Designing Data-Intensive Apps", "Comprehensive engineering guide to distributed systems and storage.", "Books", ProductCondition.NEW, "standard", 44.00, 50, "programming,systems,book,engineering", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600"),
    ("AI Product Builder Handbook", "Practical playbook for shipping LLM and ML-powered products.", "Books", ProductCondition.NEW, "standard", 29.00, 45, "ai,product,book,business", "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600"),
    ("Brand Identity & Logo Design", "Complete custom brand kit: 3 logo concepts, palette, and typography.", "Services", ProductCondition.NEW, "standard", 180.00, 99, "design,logo,branding,service", "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=600"),
    ("Full-Stack MVP Code Audit", "2-hour architecture, security, and performance review for web apps.", "Services", ProductCondition.NEW, "premium", 250.00, 99, "consulting,audit,code,service", "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600"),
]


def _refresh_ml(db) -> None:
    active = db.query(Product).filter(Product.is_active == True).all()  # noqa: E712
    items = [
        (int(p.id), f"{p.title} {p.category} {p.tags} {p.brand_tier} {p.description}")
        for p in active
    ]
    ml_predictor.ensure_models(items)
    ml_predictor.refresh_recommender(items)


def seed_database() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            print("Database already seeded. Refreshing ML models...")
            _refresh_ml(db)
            return

        admin = User(
            email="admin@shopai.com",
            full_name="Platform Admin",
            password_hash=hash_password("admin123"),
            role=UserRole.ADMIN,
        )
        seller1 = User(
            email="seller1@shopai.com",
            full_name="Abebe Tech",
            password_hash=hash_password("seller123"),
            role=UserRole.SELLER,
            store_name="Abebe Tech & Gear",
        )
        seller2 = User(
            email="seller2@shopai.com",
            full_name="Sara Studio",
            password_hash=hash_password("seller123"),
            role=UserRole.SELLER,
            store_name="Sara Living & Craft",
        )
        buyer1 = User(
            email="buyer1@shopai.com",
            full_name="Dawit Bekele",
            password_hash=hash_password("buyer123"),
            role=UserRole.BUYER,
        )
        buyer2 = User(
            email="buyer2@shopai.com",
            full_name="Hana Tesfaye",
            password_hash=hash_password("buyer123"),
            role=UserRole.BUYER,
        )

        db.add_all([admin, seller1, seller2, buyer1, buyer2])
        db.commit()
        for u in (admin, seller1, seller2, buyer1, buyer2):
            db.refresh(u)

        products = []
        for idx, item in enumerate(SAMPLE_PRODUCTS):
            title, desc, cat, cond, tier, price, stock, tags, img = item
            seller = seller1 if idx % 2 == 0 else seller2
            p = Product(
                seller_id=seller.id,
                title=title,
                description=desc,
                category=cat,
                condition=cond,
                brand_tier=tier,
                price=price,
                stock=stock,
                tags=tags,
                image_url=img,
            )
            products.append(p)
        db.add_all(products)
        db.commit()
        for p in products:
            db.refresh(p)

        # Sample completed order for buyer1 so personalized recommendations have history
        order1 = Order(
            buyer_id=buyer1.id,
            status=OrderStatus.DELIVERED,
            total_amount=products[0].price + products[3].price,
            shipping_address="Bole Sub-City, Addis Ababa",
            payment_status="paid",
        )
        db.add(order1)
        db.commit()
        db.refresh(order1)

        db.add_all([
            OrderItem(order_id=order1.id, product_id=products[0].id, quantity=1, unit_price=products[0].price),
            OrderItem(order_id=order1.id, product_id=products[3].id, quantity=1, unit_price=products[3].price),
        ])

        # Sample reviews
        db.add_all([
            Review(product_id=products[0].id, buyer_id=buyer1.id, rating=5, comment="Crystal clear audio and great noise cancellation!"),
            Review(product_id=products[3].id, buyer_id=buyer1.id, rating=5, comment="Feels super solid to type on every day."),
            Review(product_id=products[8].id, buyer_id=buyer2.id, rating=4, comment="Makes rich espresso, warms up quickly."),
        ])

        # Sample chat message & notification
        db.add(
            Message(
                sender_id=buyer1.id,
                receiver_id=seller1.id,
                product_id=products[1].id,
                content="Hi! Does the UltraBook Pro 14 come with a warranty?",
            )
        )
        db.add(
            Notification(
                user_id=buyer1.id,
                title="Order Delivered",
                body=f"Order #{order1.id} has been delivered. Enjoy your items!",
            )
        )
        db.commit()

        _refresh_ml(db)
        print("Seeded database and trained both ML models successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
