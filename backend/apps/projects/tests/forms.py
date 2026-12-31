def form_of(project, **changes):
    fields = ["name", "objective", "problem", "description", "notes", "priority"]
    return (
        {name: getattr(project, name) for name in fields}
        | {
            "category": project.category_id,
            "planned_start": project.planned_start and project.planned_start.isoformat(),
            "planned_end": project.planned_end and project.planned_end.isoformat(),
            "version": project.version,
        }
        | changes
    )
