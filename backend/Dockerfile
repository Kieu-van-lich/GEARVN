# Multi-stage build for Render (Free tier 512MB RAM)
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Copy solution and project files first for Docker layer caching
COPY Gearvn.slnx ./
COPY Gearvn.Core/Gearvn.Core.csproj Gearvn.Core/
COPY Gearvn.Infrastructure/Gearvn.Infrastructure.csproj Gearvn.Infrastructure/
COPY Gearvn.Api/Gearvn.Api.csproj Gearvn.Api/

RUN dotnet restore Gearvn.Api/Gearvn.Api.csproj

# Copy source code and publish
COPY Gearvn.Core/ Gearvn.Core/
COPY Gearvn.Infrastructure/ Gearvn.Infrastructure/
COPY Gearvn.Api/ Gearvn.Api/

RUN dotnet publish Gearvn.Api/Gearvn.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_gcServer=0 \
    DOTNET_EnableWriteXorExecute=0

EXPOSE 8080

COPY --from=build /app/publish .

ENTRYPOINT ["dotnet", "Gearvn.Api.dll"]
