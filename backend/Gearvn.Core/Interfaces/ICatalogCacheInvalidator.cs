namespace Gearvn.Core.Interfaces;

public interface ICatalogCacheInvalidator
{
    int Version { get; }
    void Invalidate();
}
