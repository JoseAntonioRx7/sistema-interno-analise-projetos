from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.requests import validated

from ..selectors import dashboard
from . import serializers as s


class DashboardView(APIView):
    @extend_schema(
        operation_id="get_dashboard",
        parameters=[s.DashboardFilters],
        responses={200: s.DashboardOutput},
    )
    def get(self, request):
        filters = validated(s.DashboardFilters, request.query_params)
        return Response(s.DashboardOutput(dashboard(**filters), context={"request": request}).data)
