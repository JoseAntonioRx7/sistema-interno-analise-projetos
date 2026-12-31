from django.db import migrations


class Migration(migrations.Migration):
    """Comentários passam para o app `comments`. A tabela só muda de nome, com seus dados."""

    dependencies = [("tasks", "0001_tasks")]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[migrations.AlterModelTable("comment", "comments_comment")],
            state_operations=[migrations.DeleteModel("Comment")],
        ),
    ]
