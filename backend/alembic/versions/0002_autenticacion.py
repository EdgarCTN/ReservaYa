"""autenticacion

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('tokens_recuperacion',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('expira_en', sa.DateTime(timezone=True), nullable=False),
    sa.Column('usado_en', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], name=op.f('fk_tokens_recuperacion_usuario_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_tokens_recuperacion')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_tokens_recuperacion_token_hash'))
    )
    op.create_index(op.f('ix_tokens_recuperacion_usuario_id'), 'tokens_recuperacion', ['usuario_id'], unique=False)
    op.add_column('usuarios', sa.Column('version_sesion', sa.Integer(), server_default=sa.text('0'), nullable=False))


def downgrade() -> None:
    op.drop_column('usuarios', 'version_sesion')
    op.drop_index(op.f('ix_tokens_recuperacion_usuario_id'), table_name='tokens_recuperacion')
    op.drop_table('tokens_recuperacion')
