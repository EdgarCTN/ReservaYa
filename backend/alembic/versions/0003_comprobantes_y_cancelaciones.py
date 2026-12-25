"""comprobantes y cancelaciones

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('comprobantes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('reserva_id', sa.Integer(), nullable=False),
    sa.Column('metodo', sa.String(length=20), nullable=False),
    sa.Column('numero_operacion', sa.String(length=30), nullable=False),
    sa.Column('archivo', sa.String(length=300), nullable=False),
    sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("metodo IN ('yape', 'transferencia')", name=op.f('ck_comprobantes_metodo')),
    sa.ForeignKeyConstraint(['reserva_id'], ['reservas.id'], name=op.f('fk_comprobantes_reserva_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_comprobantes')),
    sa.UniqueConstraint('reserva_id', name=op.f('uq_comprobantes_reserva_id'))
    )
    op.add_column('reservas', sa.Column('motivo_rechazo', sa.String(length=200), nullable=True))
    op.add_column('reservas', sa.Column('cancelada_por', sa.String(length=10), nullable=True))
    op.add_column('reservas', sa.Column('cancelada_en', sa.DateTime(timezone=True), nullable=True))
    op.add_column('reservas', sa.Column('monto_reembolso', sa.Numeric(precision=10, scale=2), nullable=True))
    op.add_column('reservas', sa.Column('reprogramaciones', sa.Integer(), server_default=sa.text('0'), nullable=False))
    op.add_column('usuarios', sa.Column('datos_pago', sa.String(length=300), server_default='', nullable=False))


def downgrade() -> None:
    op.drop_column('usuarios', 'datos_pago')
    op.drop_column('reservas', 'reprogramaciones')
    op.drop_column('reservas', 'monto_reembolso')
    op.drop_column('reservas', 'cancelada_en')
    op.drop_column('reservas', 'cancelada_por')
    op.drop_column('reservas', 'motivo_rechazo')
    op.drop_table('comprobantes')
