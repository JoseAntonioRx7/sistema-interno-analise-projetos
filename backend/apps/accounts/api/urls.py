from django.urls import path

from . import views

urlpatterns = [
    path("auth/login", views.LoginView.as_view()),
    path("auth/logout", views.LogoutView.as_view()),
    path("auth/me", views.MeView.as_view()),
    path("auth/check-link", views.CheckLinkView.as_view()),
    path("auth/set-password", views.SetPasswordView.as_view()),
    path("auth/change-password", views.ChangePasswordView.as_view()),
    path("people", views.PeopleView.as_view()),
    path("users", views.UserListView.as_view()),
    path("users/<int:user_id>", views.UserDetailView.as_view()),
    path("users/<int:user_id>/access-link", views.AccessLinkView.as_view()),
    path("users/<int:user_id>/deactivate", views.DeactivateView.as_view()),
    path("users/<int:user_id>/reactivate", views.ReactivateView.as_view()),
]
