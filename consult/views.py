from django.shortcuts import render

# Create your views here.
def consult_view(request):
    return render(request, 'consult.html')