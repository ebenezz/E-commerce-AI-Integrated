from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import (
    Complaint,
    ComplaintStatus,
    Message,
    Notification,
    Order,
    User,
    UserRole,
)

router = APIRouter(prefix="/api/complaints", tags=["complaints"])


class ComplaintCreate(BaseModel):
    order_id: int
    subject: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=5, max_length=2000)


class ComplaintUpdate(BaseModel):
    status: ComplaintStatus
    admin_note: Optional[str] = Field(default="", max_length=2000)


class ContactSellerRequest(BaseModel):
    message: str = Field(min_length=3, max_length=2000)


class ComplaintOut(BaseModel):
    id: int
    order_id: int
    buyer_id: int
    buyer_name: str
    buyer_email: str
    seller_id: Optional[int] = None
    seller_name: str
    order_total: float
    subject: str
    description: str
    status: ComplaintStatus
    admin_note: str
    created_at: str
    updated_at: str


def _serialize_complaint(c: Complaint) -> ComplaintOut:
    seller_name = "Seller"
    if c.seller:
        seller_name = str(c.seller.store_name or c.seller.full_name)
    return ComplaintOut(
        id=c.id,
        order_id=c.order_id,
        buyer_id=c.buyer_id,
        buyer_name=c.buyer.full_name if c.buyer else f"Buyer #{c.buyer_id}",
        buyer_email=c.buyer.email if c.buyer else "",
        seller_id=c.seller_id,
        seller_name=seller_name,
        order_total=round(float(c.order.total_amount), 2) if c.order else 0.0,
        subject=c.subject,
        description=c.description,
        status=c.status,
        admin_note=c.admin_note or "",
        created_at=c.created_at.isoformat(),
        updated_at=c.updated_at.isoformat(),
    )


@router.post(
    "",
    response_model=ComplaintOut,
    status_code=status.HTTP_201_CREATED,
    responses={403: {"description": "Not your order"}, 404: {"description": "Order not found"}},
)
def create_complaint(
    payload: ComplaintCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    order = db.query(Order).filter(Order.id == payload.order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.buyer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only file complaints on your own orders")

    seller_id: Optional[int] = None
    for item in order.items:
        if item.product:
            seller_id = int(item.product.seller_id)
            break

    complaint = Complaint(
        order_id=order.id,
        buyer_id=current_user.id,
        seller_id=seller_id,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        status=ComplaintStatus.OPEN,
        admin_note="",
    )
    db.add(complaint)

    admins = db.query(User).filter(User.role == UserRole.ADMIN, User.is_active == True).all()  # noqa: E712
    for admin in admins:
        db.add(
            Notification(
                user_id=admin.id,
                title=f"New Complaint on Order #{order.id}",
                body=f"{current_user.full_name}: {payload.subject.strip()}",
            )
        )

    db.commit()
    db.refresh(complaint)
    return _serialize_complaint(complaint)


@router.get("/mine", response_model=list[ComplaintOut])
def list_my_complaints(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    rows = (
        db.query(Complaint)
        .filter(Complaint.buyer_id == current_user.id)
        .order_by(Complaint.created_at.desc())
        .all()
    )
    return [_serialize_complaint(c) for c in rows]


@router.get("", response_model=list[ComplaintOut])
def list_all_complaints(
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    rows = db.query(Complaint).order_by(Complaint.created_at.desc()).all()
    return [_serialize_complaint(c) for c in rows]


@router.patch(
    "/{complaint_id}",
    response_model=ComplaintOut,
    responses={404: {"description": "Complaint not found"}},
)
def update_complaint_resolution(
    complaint_id: int,
    payload: ComplaintUpdate,
    _: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    setattr(complaint, "status", payload.status)
    setattr(complaint, "admin_note", (payload.admin_note or "").strip())
    db.add(
        Notification(
            user_id=complaint.buyer_id,
            title=f"Complaint #{complaint.id} Updated",
            body=f"Status: {payload.status.value}. {complaint.admin_note[:120]}".strip(),
        )
    )
    db.commit()
    db.refresh(complaint)
    return _serialize_complaint(complaint)


@router.post(
    "/{complaint_id}/contact-seller",
    responses={
        400: {"description": "No seller linked to this complaint"},
        404: {"description": "Complaint not found"},
    },
)
def contact_seller_about_complaint(
    complaint_id: int,
    payload: ContactSellerRequest,
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    if not complaint.seller_id:
        raise HTTPException(status_code=400, detail="No seller linked to this order")

    content = f"[Admin Support — Order #{complaint.order_id} Complaint #{complaint.id}] {payload.message.strip()}"
    db.add(
        Message(
            sender_id=admin_user.id,
            receiver_id=complaint.seller_id,
            content=content,
        )
    )
    db.add(
        Notification(
            user_id=complaint.seller_id,
            title=f"Admin Inquiry: Order #{complaint.order_id}",
            body=payload.message.strip()[:140],
        )
    )
    db.commit()
    return {"ok": True}
